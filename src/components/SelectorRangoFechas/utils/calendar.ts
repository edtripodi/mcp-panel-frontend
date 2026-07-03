import {
  today,
  getLocalTimeZone,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  CalendarDate,
} from "@internationalized/date";

export type PeriodoKey =
  | "hoy"
  | "ayer"
  | "esta-semana"
  | "semana-anterior"
  | "ultimos-30-dias"
  | "mes-en-curso"
  | "mes-anterior"
  | "custom"
  | "quincena"
  | "trimestre"
  | "hace_un_año"
  | "quincena_anterior"
  | "trimestre_anterior"
  | "año_anterior";

export interface OpcionPeriodo {
  id: PeriodoKey;
  label: string;
}

export const OPCIONES_PERIODO: OpcionPeriodo[] = [
  { id: "hoy", label: "Hoy" },
  { id: "ayer", label: "Ayer" },
  { id: "esta-semana", label: "Últimos 7 días" },
  { id: "quincena", label: "Últimos 15 días" },
  { id: "semana-anterior", label: "Semana Anterior" },
  { id: "quincena_anterior", label: "Quincena Anterior" },
  { id: "ultimos-30-dias", label: "Últimos 30 días" },
  { id: "mes-en-curso", label: "Mes en curso" },
  { id: "mes-anterior", label: "Mes Anterior" },
  { id: "trimestre", label: "Último trimestre" },
  { id: "trimestre_anterior", label: "Trimestre Anterior" },
  { id: "hace_un_año", label: "Hace un año" },
  { id: "año_anterior", label: "Año Anterior" },
  { id: "custom", label: "Personalizado" },
];

export const calcularRangoPorPeriodo = (
  key: PeriodoKey,
): { desde: CalendarDate; hasta: CalendarDate } | null => {
  const ahora = today(getLocalTimeZone());
  let desde = ahora;
  let hasta = ahora;

  switch (key) {
    case "hoy":
      break;
    case "ayer":
      desde = ahora.subtract({ days: 1 });
      hasta = ahora.subtract({ days: 1 });
      break;
    case "esta-semana":
      desde = ahora.subtract({ days: 6 });
      break;
    case "semana-anterior": {
      const semPasada = ahora.subtract({ weeks: 1 });
      desde = startOfWeek(semPasada, "es-ES");
      hasta = endOfWeek(semPasada, "es-ES");
      break;
    }
    case "ultimos-30-dias":
      desde = ahora.subtract({ days: 29 });
      break;
    case "mes-en-curso":
      desde = startOfMonth(ahora);
      break;
    case "mes-anterior": {
      const mesRef = ahora.subtract({ months: 1 });
      desde = startOfMonth(mesRef);
      hasta = endOfMonth(mesRef);
      break;
    }
    case "quincena":
      desde = ahora.subtract({ days: 15 });
      break;
    case "trimestre":
      desde = ahora.subtract({ months: 3 });
      break;
    case "hace_un_año":
      desde = ahora.subtract({ years: 1 });
      break;
    case "quincena_anterior": {
      hasta = ahora.subtract({ days: 15 });
      desde = hasta.subtract({ days: 15 });
      break;
    }
    case "trimestre_anterior": {
      const mesInicioTriActual = Math.floor((ahora.month - 1) / 3) * 3 + 1;
      const inicioTriPasado = new CalendarDate(
        ahora.year,
        mesInicioTriActual,
        1,
      ).subtract({ months: 3 });
      desde = inicioTriPasado;
      hasta = endOfMonth(inicioTriPasado.add({ months: 2 }));
      break;
    }
    case "año_anterior": {
      const anioPasado = ahora.year - 1;
      desde = new CalendarDate(anioPasado, 1, 1);
      hasta = new CalendarDate(anioPasado, 12, 31);
      break;
    }

    case "custom":
      return null;
    default:
      return { desde: ahora.subtract({ days: 29 }), hasta: ahora };
  }

  return { desde, hasta };
};
