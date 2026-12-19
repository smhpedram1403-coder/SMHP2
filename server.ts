import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

const app = express();
app.use(express.json({ limit: '4mb' }));

// Shared Gemini client using server-side secret only (never exposed to browser)
const getAiClient = (): GoogleGenAI | null => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

const VALID_TYPES = new Set([
  'box',
  'bevelBox',
  'cylinder',
  'sphere',
  'cone',
  'torus',
  'capsule',
  'plane',
  'lathe',
  'extrude',
  'empty',
]);

const VALID_ENVS = new Set([
  'daylight',
  'mintStudio',
  'warmMorning',
  'overcast',
  'sunsetRim',
  'clay',
]);

const VALID_BUMPS = new Set([
  'none',
  'grain',
  'brushed',
  'ceramic',
  'concrete',
  'panel',
  'fabric',
]);

const SCENE_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Short descriptive project name (2-4 words).' },
    description: { type: 'string', description: 'One concise sentence summarizing the 3D design.' },
    environmentPreset: {
      type: 'string',
      enum: ['daylight', 'mintStudio', 'warmMorning', 'overcast', 'sunsetRim', 'clay'],
    },
    parts: {
      type: 'array',
      description: 'Structured editable 3D scene graph parts.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          type: {
            type: 'string',
            enum: ['box', 'bevelBox', 'cylinder', 'sphere', 'cone', 'torus', 'capsule', 'plane', 'lathe', 'extrude', 'empty'],
          },
          parentId: { type: 'string', nullable: true },
          position: { type: 'array', items: { type: 'number' }, description: '[x, y, z] meters. Ground is y=0.' },
          rotationDeg: { type: 'array', items: { type: 'number' }, description: '[rx, ry, rz] degrees.' },
          scale: { type: 'array', items: { type: 'number' }, description: '[sx, sy, sz], default [1,1,1].' },
          params: {
            type: 'object',
            properties: {
              width: { type: 'number' },
              height: { type: 'number' },
              depth: { type: 'number' },
              radius: { type: 'number' },
              radiusTop: { type: 'number' },
              radiusBottom: { type: 'number' },
              tube: { type: 'number' },
              length: { type: 'number' },
              bevel: { type: 'number' },
              segments: { type: 'number' },
              radialSegments: { type: 'number' },
              extrudeDepth: { type: 'number' },
            },
          },
          material: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              color: { type: 'string', description: 'Hex color like #e8dfd1' },
              metalness: { type: 'number' },
              roughness: { type: 'number' },
              clearcoat: { type: 'number' },
              emissive: { type: 'string' },
              emissiveIntensity: { type: 'number' },
              opacity: { type: 'number' },
              bumpType: {
                type: 'string',
                enum: ['none', 'grain', 'brushed', 'ceramic', 'concrete', 'panel', 'fabric'],
              },
              bumpScale: { type: 'number' },
            },
            required: ['color', 'metalness', 'roughness'],
          },
        },
        required: ['id', 'name', 'type', 'position', 'rotationDeg', 'scale', 'params', 'material'],
      },
    },
  },
  required: ['name', 'description', 'parts'],
};

const DETAIL_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'Short summary of applied detail pass.' },
    parts: {
      type: 'array',
      description: 'Child kitbash parts placed in the parent object local space.',
      items: SCENE_SCHEMA.properties.parts.items,
    },
  },
  required: ['summary', 'parts'],
};

function sanitizeVec3(val: unknown, fallback: [number, number, number]): [number, number, number] {
  if (!Array.isArray(val) || val.length !== 3) return fallback;
  const nums = val.map((n, i) => {
    const parsed = Number(n);
    return Number.isFinite(parsed) ? Math.max(-50, Math.min(50, parsed)) : fallback[i];
  });
  return [nums[0], nums[1], nums[2]];
}

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeHex(hex: unknown, fallback: string): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return fallback;
}

function sanitizePart(raw: any, idx: number, idPrefix: string) {
  const rawType = typeof raw?.type === 'string' ? raw.type : 'box';
  const type = VALID_TYPES.has(rawType) ? rawType : 'box';
  const rawMat = raw?.material && typeof raw.material === 'object' ? raw.material : {};
  const rawParams = raw?.params && typeof raw.params === 'object' ? raw.params : {};
  const bump = typeof rawMat.bumpType === 'string' && VALID_BUMPS.has(rawMat.bumpType) ? rawMat.bumpType : 'none';

  return {
    id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 48) : `${idPrefix}_${idx}`,
    name: typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 48) : `Part ${idx + 1}`,
    type,
    parentId: typeof raw?.parentId === 'string' && raw.parentId.trim() ? raw.parentId.trim() : null,
    position: sanitizeVec3(raw?.position, [0, 0.5, 0]),
    rotationDeg: sanitizeVec3(raw?.rotationDeg, [0, 0, 0]),
    scale: sanitizeVec3(raw?.scale, [1, 1, 1]).map((s) => (Math.abs(s) < 0.01 ? 0.05 : s)) as [number, number, number],
    params: {
      width: rawParams.width !== undefined ? clamp(rawParams.width, 0.02, 20, 1) : undefined,
      height: rawParams.height !== undefined ? clamp(rawParams.height, 0.02, 20, 1) : undefined,
      depth: rawParams.depth !== undefined ? clamp(rawParams.depth, 0.02, 20, 1) : undefined,
      radius: rawParams.radius !== undefined ? clamp(rawParams.radius, 0.01, 12, 0.5) : undefined,
      radiusTop: rawParams.radiusTop !== undefined ? clamp(rawParams.radiusTop, 0, 12, 0.4) : undefined,
      radiusBottom: rawParams.radiusBottom !== undefined ? clamp(rawParams.radiusBottom, 0.01, 12, 0.5) : undefined,
      tube: rawParams.tube !== undefined ? clamp(rawParams.tube, 0.01, 4, 0.14) : undefined,
      length: rawParams.length !== undefined ? clamp(rawParams.length, 0.02, 16, 0.8) : undefined,
      bevel: rawParams.bevel !== undefined ? clamp(rawParams.bevel, 0.005, 0.4, 0.06) : undefined,
      segments: rawParams.segments !== undefined ? Math.round(clamp(rawParams.segments, 4, 32, 12)) : undefined,
      radialSegments:
        rawParams.radialSegments !== undefined ? Math.round(clamp(rawParams.radialSegments, 6, 40, 20)) : undefined,
      extrudeDepth: rawParams.extrudeDepth !== undefined ? clamp(rawParams.extrudeDepth, 0.02, 6, 0.3) : undefined,
    },
    material: {
      name: typeof rawMat.name === 'string' && rawMat.name.trim() ? rawMat.name.trim().slice(0, 32) : 'Studio Mat',
      color: sanitizeHex(rawMat.color, '#cfd8dc'),
      metalness: clamp(rawMat.metalness, 0, 1, 0.1),
      roughness: clamp(rawMat.roughness, 0.05, 1, 0.55),
      clearcoat: clamp(rawMat.clearcoat, 0, 1, 0),
      emissive: sanitizeHex(rawMat.emissive, '#000000'),
      emissiveIntensity: clamp(rawMat.emissiveIntensity, 0, 3, 0),
      opacity: clamp(rawMat.opacity, 0.1, 1, 1),
      bumpType: bump,
      bumpScale: clamp(rawMat.bumpScale, 0, 0.25, 0.02),
    },
  };
}

function parseJsonSafe(rawText: string | undefined) {
  if (!rawText) throw new Error('Empty response from model.');
  const trimmed = rawText.trim().replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
  return JSON.parse(trimmed);
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

app.post('/api/generate-batch', async (req: Request, res: Response) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const rawPrompts = Array.isArray(req.body?.prompts) ? req.body.prompts : [];
    const prompts = rawPrompts
      .filter((p: unknown): p is string => typeof p === 'string' && p.trim().length > 0)
      .map((p: string) => p.trim().slice(0, 400))
      .slice(0, 6);

    if (prompts.length === 0) {
      res.status(400).json({ error: 'Provide between 1 and 6 non-empty project prompts.' });
      return;
    }

    const style = typeof req.body?.style === 'string' ? req.body.style.slice(0, 100) : 'Clean cheerful industrial & diorama design';
    const detailLevel =
      req.body?.detailLevel === 'clean' || req.body?.detailLevel === 'detailed'
        ? req.body.detailLevel
        : 'balanced';

    const targetParts =
      detailLevel === 'clean' ? '8 to 12' : detailLevel === 'detailed' ? '18 to 26' : '12 to 18';

    const systemInstruction = `You are a senior 3D industrial designer and CAD layout architect building structured, editable Three.js scene graphs in meters (+Y up, ground plane at y=0).
Rules:
- Assemble objects from ${targetParts} distinct, well-proportioned parts (primary silhouette, secondary assemblies, crisp trim/accent details).
- Use real-world proportions centered around X=0, Z=0 so the subject fits cleanly inside a 3m x 3m x 3m studio turntable.
- Rest bottom-most parts flush on y=0 (never floating). Remember primitive origins are at their center (e.g., a box of height 0.4 resting on ground has position.y = 0.2).
- Vary material roughness by >= 0.25 and metalness intentionally between adjacent parts (matte ceramics/wood vs satin painted metal vs brushed steel/brass vs warm emissive accents).
- Prefer bevelBox for chamfered housings, furniture tops, panels, and blocks; cylinder for shafts/legs/beacons; torus for collars/rims/rings; capsule for handles/rounded cushions.
- Keep colors harmonious, bright, cheerful, and daylight-ready. Avoid garish neon.
- Use simple string IDs for parts and optional parentId references to organize sub-assemblies hierarchically (e.g. a base "body" part with attached detail parts).`;

    const results = await Promise.allSettled(
      prompts.map(async (prompt: string, index: number) => {
        const interaction = await ai.interactions.create({
          model: MODEL_NAME,
          input: `Design a 3D studio scene for: "${prompt}".\nVisual style: ${style}.\nBuild a crisp, cohesive multi-part editable scene graph.`,
          system_instruction: systemInstruction,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: SCENE_SCHEMA,
          },
        });

        const parsed = parseJsonSafe(interaction.output_text);
        const rawParts = Array.isArray(parsed?.parts) ? parsed.parts.slice(0, 32) : [];
        const env =
          typeof parsed?.environmentPreset === 'string' && VALID_ENVS.has(parsed.environmentPreset)
            ? parsed.environmentPreset
            : 'daylight';

        return {
          promptIndex: index,
          prompt,
          name: typeof parsed?.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 42) : `Concept ${index + 1}`,
          description:
            typeof parsed?.description === 'string' && parsed.description.trim()
              ? parsed.description.trim().slice(0, 220)
              : prompt,
          environmentPreset: env,
          parts: rawParts.map((p: any, pIdx: number) => sanitizePart(p, pIdx, `gen_${index}`)),
        };
      }),
    );

    const projects: any[] = [];
    const errors: Array<{ promptIndex: number; prompt: string; error: string }> = [];

    results.forEach((result, i) => {
      if (result.status === 'fulfilled') {
        projects.push(result.value);
      } else {
        const message = result.reason instanceof Error ? result.reason.message : 'Generation failed.';
        errors.push({ promptIndex: i, prompt: prompts[i], error: message });
      }
    });

    if (projects.length === 0) {
      res.status(502).json({
        error: errors[0]?.error || 'All project generations failed.',
        errors,
      });
      return;
    }

    res.json({ projects, errors });
  } catch (err: any) {
    console.error('Error in /api/generate-batch:', err);
    res.status(500).json({ error: err?.message || 'Unexpected server error during batch generation.' });
  }
});

app.post('/api/detail-pass', async (req: Request, res: Response) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Use Procedural Pass or configure GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const objectSummary = req.body?.objectSummary;
    const passType = typeof req.body?.passType === 'string' ? req.body.passType.slice(0, 40) : 'trims';
    const instruction = typeof req.body?.instruction === 'string' ? req.body.instruction.trim().slice(0, 350) : '';
    const bounds = req.body?.existingBounds || { size: [1, 1, 1], center: [0, 0, 0] };
    const size = sanitizeVec3(bounds?.size, [1, 1, 1]).map((v) => Math.max(0.05, Math.abs(v))) as [number, number, number];

    if (!objectSummary || typeof objectSummary !== 'object') {
      res.status(400).json({ error: 'Missing selected object metadata.' });
      return;
    }

    const systemInstruction = `You are a hard-surface 3D modeling specialist performing a targeted Detail & Kitbash Pass on an existing part.
You MUST output 4 to 10 editable child parts positioned in the PARENT OBJECT'S LOCAL COORDINATE SPACE.
The parent object's local bounding box spans roughly:
- X: [-${(size[0] / 2).toFixed(3)}, +${(size[0] / 2).toFixed(3)}] (width ${size[0].toFixed(3)}m)
- Y: [-${(size[1] / 2).toFixed(3)}, +${(size[1] / 2).toFixed(3)}] (height ${size[1].toFixed(3)}m)
- Z: [-${(size[2] / 2).toFixed(3)}, +${(size[2] / 2).toFixed(3)}] (depth ${size[2].toFixed(3)}m)

Placement Rules:
- Keep every detail part seated flush on or slightly protruding (0.005m to 0.06m) from the parent surface so the parent silhouette is strictly preserved.
- Use complementary contrast materials (e.g., brushed steel fasteners, matte graphite vents, subtle brass or warm coral trims).
- Focus specifically on the requested pass type ("${passType}").`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: `Selected parent part: ${JSON.stringify(objectSummary)}\nDetail Pass Type: ${passType}\nExtra direction: ${instruction || 'Add crisp, balanced industrial surface detail appropriate for this part.'}`,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: DETAIL_SCHEMA,
      },
    });

    const parsed = parseJsonSafe(interaction.output_text);
    const rawParts = Array.isArray(parsed?.parts) ? parsed.parts.slice(0, 18) : [];

    res.json({
      summary: typeof parsed?.summary === 'string' ? parsed.summary.slice(0, 180) : `Added ${rawParts.length} detail parts.`,
      parts: rawParts.map((p: any, i: number) => sanitizePart(p, i, `det_${passType}`)),
    });
  } catch (err: any) {
    console.error('Error in /api/detail-pass:', err);
    res.status(500).json({ error: err?.message || 'Detail pass generation failed.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, '..', 'dist');
    const altDist = path.resolve(__dirname, 'dist');
    const staticDir = fs.existsSync(distPath) ? distPath : altDist;
    app.use(express.static(staticDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Solstice 3D Studio listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
