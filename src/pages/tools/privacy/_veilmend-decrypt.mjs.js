// Serves scripts/veilmend-decrypt.mjs as a download, so people can open their files without this site.
import source from "../../../../scripts/veilmend-decrypt.mjs?raw";
export const GET = () => new Response(source, { headers: { "Content-Type": "text/javascript; charset=utf-8" } });
