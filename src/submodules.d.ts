// Ambient declarations para los submódulos externos.
//
// `src/core` (ProyectoReact-core) y `src/modules/serviceAuth`
// (ProyectoReact-ServiceAuth) son git submodules externos; cada uno tiene
// su propio build y typecheck. El tsconfig del panel los excluye por path,
// pero los imports via alias (`@core/*`, `@auth/*`) igual arrastran archivos
// alcanzables por trace — con estas declaraciones ambient tsc los trata
// como `any` y no re-valida su interior.
//
// Trade-off consciente: perdemos autocomplete cross-boundary. Si tocás el
// contrato del submódulo (props de LoginProvider, exports de utilsAuth),
// verificá en el propio repo del submódulo antes de mergear.

declare module "@core/*";
declare module "@auth/*";
