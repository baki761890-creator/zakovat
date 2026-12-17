import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiStopCircle } from 'react-icons/fi';
import { AppLayout } from '../../components/layout/AppLayout';
import { useTranslation } from '../../hooks/useTranslation';
import { listGamesAdmin, terminateGameAdmin } from '../../services/gameService';
import { listAllRoomsAdmin, terminateRoomAdmin } from '../../services/roomService';
import { GameSession, Room } from '../../types';

export function GameManagementPage() {
  const { t, tStatus } = useTranslation();
  const [games, setGames] = useState<GameSession[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [gList, rList] = await Promise.all([
        listGamesAdmin(80),
        listAllRoomsAdmin(80),
      ]);
      setGames(gList);
      setRooms(rList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  return (
    <AppLayout title={t('admin.gamesTitle')}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/admin"
            className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
          >
            {t('admin.navOverview')}
          </Link>
          <Link
            to="/admin/questions"
            className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
          >
            {t('admin.navQuestionsShort')}
          </Link>
          <Link
            to="/admin/users"
            className="px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] hover:border-[#4F46E5] dark:hover:border-[#818CF8] text-[#172033] dark:text-[#F8FAFC] text-xs font-semibold transition-colors"
          >
            {t('admin.navUsersShort')}
          </Link>
          <Link
            to="/admin/games"
            className="px-4 py-2 rounded-xl bg-[#4F46E5] dark:bg-[#818CF8] text-white dark:text-[#0B1020] font-semibold text-xs shadow-xs"
          >
            {t('admin.navGamesShort')}
          </Link>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Rooms Monitor */}
          <section className="zk-card p-6 space-y-4">
            <h2 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
              {t('admin.roomsCount', { count: rooms.length })}
            </h2>
            {loading ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('admin.loadingRooms')}</p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#263449] max-h-[460px] overflow-y-auto">
                {rooms.map((r) => (
                  <div key={r.roomId} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#172033] dark:text-[#F8FAFC] truncate">
                        {r.name}
                      </div>
                      <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                        {t('admin.roomLine', {
                          code: r.roomCode,
                          format: r.format,
                          count: r.participantUids.length,
                          max: r.maxPlayers,
                          status: tStatus('room', r.status).toUpperCase(),
                        })}
                      </div>
                    </div>
                    {(r.status === 'waiting' || r.status === 'in_game') && (
                      <button
                        type="button"
                        onClick={() => {
                          void terminateRoomAdmin(r.roomId).then(loadAll);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#DC2626]/10 dark:bg-rose-500/15 text-[#DC2626] dark:text-rose-400 hover:bg-[#DC2626]/20 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                      >
                        <FiStopCircle className="w-3.5 h-3.5" />
                        {t('admin.terminate')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Games Monitor */}
          <section className="zk-card p-6 space-y-4">
            <h2 className="font-display font-semibold text-base text-[#172033] dark:text-[#F8FAFC]">
              {t('admin.gamesCount', { count: games.length })}
            </h2>
            {loading ? (
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t('admin.loadingGames')}</p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#263449] max-h-[460px] overflow-y-auto">
                {games.map((g) => (
                  <div key={g.gameId} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold font-mono text-[#172033] dark:text-[#F8FAFC] truncate">
                        {g.gameId}
                      </div>
                      <div className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                        {t('admin.gameLine', {
                          format: g.format,
                          round: g.currentRoundIndex + 1,
                          total: g.totalRounds,
                          a: g.teamScores.A,
                          b: g.teamScores.B,
                          status: tStatus('game', g.status).toUpperCase(),
                        })}
                      </div>
                    </div>
                    {g.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => {
                          void terminateGameAdmin(g.gameId, g.roomId).then(loadAll);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#DC2626]/10 dark:bg-rose-500/15 text-[#DC2626] dark:text-rose-400 hover:bg-[#DC2626]/20 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                      >
                        <FiStopCircle className="w-3.5 h-3.5" />
                        {t('admin.endGame')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </AppLayout>
  );
}
