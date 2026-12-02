import { NextResponse } from 'next/server';
import { ligarBD } from '@/lib/ligarBD';
import { exigirSessao } from '@/lib/permissoesServidor';
import Reservation from '@/models/Reservation';

export const dynamic = 'force-dynamic'

export async function GET() {
    const { erro } = await exigirSessao();
    if (erro) return erro;
    try {
        await ligarBD();

        // Agregação para contar fontes de marketing
        const stats = await Reservation.aggregate([
            {
                $match: {
                    marketingSource: { $exists: true, $ne: "" }
                }
            },
            {
                $group: {
                    _id: "$marketingSource",
                    count: { $sum: 1 },
                    // Coletar notas se for "Outro"
                    notes: {
                        $push: {
                            $cond: [
                                { $eq: ["$marketingSource", "Outro"] },
                                "$marketingNotes",
                                "$$REMOVE"
                            ]
                        }
                    }
                }
            },
            { $sort: { count: -1 } }
        ]);

        return NextResponse.json(stats);
    } catch (error: any) {
        console.error("Erro estatisticas marketing:", error);
        return NextResponse.json({ error: 'Erro ao gerar estatísticas' }, { status: 500 });
    }
}
