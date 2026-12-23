'use client';

// Lista de técnicos da implantação, buscada só quando uma aba que precisa dela é aberta
// (antes a página buscava sempre, ao abrir o portal; 23/12/2026, cartão #155).

import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';

export function useTecnicos() {
  const [tecnicos, setTecnicos] = useState<any[]>([]);
  useEffect(() => { apiClient.getTecnicosImplantacao().then(r => setTecnicos(r.data?.data || [])).catch(() => {}); }, []);
  return tecnicos;
}
