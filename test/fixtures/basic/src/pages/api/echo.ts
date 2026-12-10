import type { APIRoute } from 'astro';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const body = await request.arrayBuffer();
  return new Response(String(body.byteLength));
};
