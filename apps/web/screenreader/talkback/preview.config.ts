// `vite preview` of the TalkBack tests. The build has no content pack, so the pack requests go to
// the stand-in server too (stub.ts).
import { defineConfig } from 'vite';

const target = process.env.OT_API_URL;

export default defineConfig({ preview: { proxy: { '/api': target!, '/packs': target! } } });
