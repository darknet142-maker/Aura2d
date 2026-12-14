import React from 'react';
import { ChevronRight, Shield } from 'lucide-react';
import type { AdminSpaceDef } from '../../types/admin-spaces.types';

export interface AdminBreadcrumbProps {
  currentSpace: AdminSpaceDef;
  subSection?: string;
}

export const AdminBreadcrumb: React.FC<AdminBreadcrumbProps> = ({ currentSpace, subSection }) => {
  return (
    <nav aria-label="Fil d'Ariane de navigation" className="flex items-center gap-1.5 text-[11px] text-[#5E6582]">
      <div className="flex items-center gap-1 hover:text-[#08051B] transition">
        <Shield className="w-3.5 h-3.5 text-[#0D9488]" />
        <span>Studio Admin 2.0</span>
      </div>
      <ChevronRight className="w-3 h-3 text-[#5E6582]/50" />
      <span className="font-bold text-[#08051B] flex items-center gap-1">
        <span className="font-mono text-[#0D9488]">{currentSpace.code}</span>
        <span>{currentSpace.name}</span>
      </span>
      {subSection && (
        <>
          <ChevronRight className="w-3 h-3 text-[#5E6582]/50" />
          <span className="text-[#B45309] font-medium">{subSection}</span>
        </>
      )}
    </nav>
  );
};

