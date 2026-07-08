// El `authService.ts` del submódulo importa `ResponseGetPerfil` y
// `BodyPatchActualizarPerfil` desde su barril de tipos, pero esos
// identificadores no están declarados. TS no se queja porque el
// tsconfig del panel excluye el submódulo. Definimos acá el shape
// que el back devuelve (idéntico al usado por Boxito en runtime)
// para que los consumers del adapter tengan autocomplete.

export interface PerfilUsuario {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email_masked: string;
  phone_masked: string;
  has_email: boolean;
  has_phone: boolean;
}

export interface PatchPerfilBody {
  first_name?: string;
  last_name?: string;
}
