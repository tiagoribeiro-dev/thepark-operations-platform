import { NextResponse } from 'next/server';
import { ligarBD } from '@/lib/ligarBD';
import SwapLog from '@/models/SwapLog';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export const dynamic = 'force-dynamic'


export async function GET(req: Request) {
  try {
    // Check authentication
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const start = searchParams.get('start');
    const end = searchParams.get('end');

    if (!start || !end) {
      return NextResponse.json({ error: 'Datas inválidas' }, { status: 400 });
    }

    await ligarBD();
    
    const swapLogs = await SwapLog.find({
      date: { $gte: start, $lte: end }
    }).sort({ createdAt: -1 });

    return NextResponse.json({ swapLogs });
  } catch (error) {
    console.error('Erro ao buscar histórico de trocas:', error);
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 });
  }
}
