import { eq, sql } from 'drizzle-orm';
import { type AITokens } from '@/shared/types/ai';
import type { SQLiteDB } from '@/shared/types/db';
import { tokenUsage } from '../../../shared/schema';

export type NewTokenUsage = typeof tokenUsage.$inferInsert;

export async function logUsage(
    db: SQLiteDB,
    record: NewTokenUsage
): Promise<{ success: boolean; data?: AITokens; msg: string }> {
    let result;
    try {
        await db.insert(tokenUsage).values(record);
        result = await db
            .select()
            .from(tokenUsage)
            .where(eq(tokenUsage.id, record.id));
    } catch (err) {
        console.log('failed to insert token usage', err);
    }
    if (result) {
        return {
            success: true,
            data: result?.[0],
            msg: 'successfully logged token usage',
        };
    }
    return { success: false, msg: 'failed to log token usage' };
}

export async function getUsageStats(
    db: SQLiteDB,
    period: 'today' | 'month',
    projectId: string | null
): Promise<{ tokensConsumed: number; requestCount: number }> {
    const now = new Date();
    let startDate: Date;

    if (period === 'today') {
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else {
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    const filter = projectId
        ? sql`${tokenUsage.createdAt} >= ${startDate.getTime()} AND ${tokenUsage.projectId} = ${projectId}`
        : sql`${tokenUsage.createdAt} >= ${startDate.getTime()}`;

    const results = await db
        .select({
            tokensConsumed: sql<number>`COALESCE(SUM(${tokenUsage.totalTokens}), 0)`,
            requestCount: sql<number>`COUNT(*)`,
        })
        .from(tokenUsage)
        .where(filter);

    return {
        tokensConsumed: Number(results[0]?.tokensConsumed || 0),
        requestCount: Number(results[0]?.requestCount || 0),
    };
}
