import { Moon, Sun, Sunset } from 'lucide-react';

// El ícono y el color de cada saludo: sol de día, atardecer por la tarde y luna de noche. Los colores tienen su versión para el tema claro y para el oscuro.
export const ICONOS_SALUDO = {
  'saludo-dia': { Icono: Sun, tono: 'text-amber-600 dark:text-amber-400' },
  'saludo-tarde': { Icono: Sunset, tono: 'text-orange-600 dark:text-orange-400' },
  'saludo-noche': { Icono: Moon, tono: 'text-indigo-600 dark:text-indigo-300' },
};
