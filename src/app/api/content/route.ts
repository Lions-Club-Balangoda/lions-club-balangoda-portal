import { NextResponse } from 'next/server.js';
import { getSiteContentMap } from '../../../lib/site-content-repository.ts';

export async function GET() {
  const data = getSiteContentMap();
  return NextResponse.json(
    {
      success: true,
      data,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    }
  );
}
