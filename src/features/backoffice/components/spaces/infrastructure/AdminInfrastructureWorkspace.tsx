import React, { useState } from 'react';
import { SquaredUpObservabilityCard } from './SquaredUpObservabilityCard';
import { AdminDatabaseManager } from '../../AdminDatabaseManager';
import type { ReturnTypeUseDropPlatformController } from '../../../../listener/hooks/useDropPlatformController';

export interface AdminInfrastructureWorkspaceProps {
  ctrl: ReturnTypeUseDropPlatformController;
}

export const AdminInfrastructureWorkspace: React.FC<AdminInfrastructureWorkspaceProps> = ({ ctrl }) => {
  const [subTab, setSubTab] = useState<'METRICS' | 'ENTITIES'>('METRICS');

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex items-center gap-2 p-1 rounded-xl bg-white border border-[#E2E5F1] w-fit text-xs">
        <button
          type="button"
          onClick={() => setSubTab('METRICS')}
          className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer transition ${
            subTab === 'METRICS' ? 'bg-[#5448EE] text-white shadow-sm' : 'text-[#5E6582] hover:text-[#08051B]'
          }`}
        >
          Observabilité &amp; Disponibilité (100.00%)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('ENTITIES')}
          className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer transition ${
            subTab === 'ENTITIES' ? 'bg-[#E9FBF7] text-[#0F766E] border border-[#0D9488]/30' : 'text-[#5E6582] hover:text-[#08051B]'
          }`}
        >
          Base de Données Métiers &amp; Entités SQL
        </button>
      </div>

      <SquaredUpObservabilityCard
        supabaseHealthMsg={ctrl.supabaseHealthMsg}
        queueLength={ctrl.syncSnapshot.queue.length}
        onForceClearCache={() => {
          ctrl.refreshAllCloudData();
          ctrl.pushNotification(
            'Cache purgé avec succès',
            'Toutes les pistes et métadonnées ont été rechargées depuis le serveur central et Supabase.',
            'DATABASE'
          );
        }}
      />

      {subTab === 'ENTITIES' && (
        <AdminDatabaseManager
          supabaseHealthMsg={ctrl.supabaseHealthMsg}
          entityDb={ctrl.entityDb}
          onRegisterEntity={ctrl.handleRegisterEntityInDb}
          onDeleteEntity={ctrl.handleDeleteEntityFromDb}
          onSaveAndSyncAll={ctrl.handleSaveAndSyncAllAdmin}
          pushNotification={ctrl.pushNotification}
        />
      )}
    </div>
  );
};
