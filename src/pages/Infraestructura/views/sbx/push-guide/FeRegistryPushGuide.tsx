import { Button } from "@heroui/button";
import { Chip } from "@heroui/chip";
import { Divider } from "@heroui/divider";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
} from "@heroui/modal";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Upload,
} from "lucide-react";
import { getRegistryTokens } from "../../../../../api/managementClient";
import { useWorkspace } from "../../../../../contexts/WorkspaceContext";
import { CodeBlockWithCopy } from "./CodeBlockWithCopy";
import { RegistryTokensSection } from "./RegistryTokensSection";

const REGISTRY_HOST = "registry.indetec.com.ar";
const WORKFLOW_DOC_URL = "/docs/workflow/fe_registry_push";

export interface FeRegistryPushGuideProps {
  fpSlug: string;
  isOpen: boolean;
  onClose: () => void;
}

/** Guía inline estilo GitHub "Quick setup — first push" para pushear una
 *  imagen FE al registry. Pasos numerados con bloques `<code>` + botón
 *  copy, `<fp_slug>` prellenado del item seleccionado, email prellenado
 *  del user autenticado. Sub-sección colapsable con mint/list/revoke de
 *  tokens.
 *
 *  El comando canónico de publicación es el script wrapper
 *  `src/core/docker/update-fe-image.sh sbx|prd` — hornea el default SBX,
 *  aplica el plugin de runtime `config.js` y hace build+login+push en un
 *  solo pass. NO exponemos los subscripts (`build-image.sh` /
 *  `push-image.sh`) ni un `docker build` crudo: sin el plugin la imagen
 *  arranca sin `/usr/share/nginx/html/config.js` (entrypoint falla).
 *
 *  Verificación local: se corre ANTES del push levantando `npm run dev`,
 *  o DESPUÉS del push corriendo la imagen ya publicada con `docker run`
 *  (por si querés confirmar el bundle real antes de que el mount pase a
 *  live). El paso de verificación queda antes del script para el primer
 *  flujo, con un warning explícito de retención (5 tags/repo).
 *
 *  Sin toast (peculiaridad #1). Los errores de mint/revoke los maneja
 *  `RegistryTokensSection` inline con `ApiErrorMessage`. */
export function FeRegistryPushGuide({
  fpSlug,
  isOpen,
  onClose,
}: FeRegistryPushGuideProps) {
  const { me } = useWorkspace();
  const userEmail = me.email ?? "<tu-email>";
  const webRepo = `${fpSlug}_web`;

  const tokensQuery = useQuery({
    queryKey: ["getRegistryTokens"],
    queryFn: async () =>
      (await getRegistryTokens()).filter((t) => !t.revoked),
    staleTime: 30_000,
    enabled: isOpen,
  });

  const hasTokens = (tokensQuery.data?.length ?? 0) > 0;
  const tokensCollapsed = tokensQuery.isSuccess && hasTokens;

  const devCmd = "npm run dev";
  const smokeCmd = "curl -fsS http://localhost:5173/ | head -n 5";
  const exportCredsCmd =
    `export REGISTRY_USER=${userEmail}\nexport REGISTRY_TOKEN=<pegá-acá-el-token>`;
  const publishSbxCmd = `IMAGE=${webRepo} ./src/core/docker/update-fe-image.sh sbx`;
  const publishPrdCmd = `IMAGE=${webRepo} ./src/core/docker/update-fe-image.sh prd`;
  const runPublishedCmd =
    `docker run --rm -p 8080:80 ${REGISTRY_HOST}/${webRepo}:$(git rev-parse --short HEAD)-sbx`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="3xl"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-2">
          <Upload size={18} className="text-primary" />
          <div className="flex flex-col">
            <span>Cómo pushear al registry</span>
            <span className="text-xs text-default-500 font-normal">
              FP <code className="font-mono">{fpSlug}</code> ·{" "}
              <code className="font-mono">{REGISTRY_HOST}</code>
            </span>
          </div>
        </ModalHeader>
        <ModalBody className="gap-4">
          <Step n={1} title="¿Tenés un token de registry?" done={hasTokens}>
            <TokenStatusBanner
              loading={tokensQuery.isLoading}
              hasTokens={hasTokens}
              errorNode={
                tokensQuery.isError ? (
                  <p className="text-xs text-danger">
                    No pude consultar tu lista de tokens. Podés seguir con el
                    mint desde la sección de gestión abajo.
                  </p>
                ) : null
              }
            />
            <div className="mt-3">
              <RegistryTokensSection
                userEmail={userEmail}
                registryHost={REGISTRY_HOST}
                defaultCollapsed={tokensCollapsed}
              />
            </div>
          </Step>

          <Divider />

          <Step n={2} title="Verificá localmente ANTES de publicar">
            <div className="flex items-start gap-2 rounded-md border border-warning-300 bg-warning-50 px-3 py-2">
              <AlertTriangle
                size={14}
                className="text-warning-700 shrink-0 mt-0.5"
              />
              <div className="space-y-1">
                <p className="text-xs text-warning-800 font-semibold">
                  El registry conserva sólo los 5 tags más nuevos por repo.
                </p>
                <p className="text-xs text-warning-800">
                  Si publicás una imagen rota gastás uno de esos 5 slots y el
                  auto-mount la deja como la que corre en sandbox. Corré la
                  app localmente y andá los flujos críticos antes del push.
                </p>
              </div>
            </div>

            <p className="text-xs text-default-500 mt-2">
              Levantá dev y navegá los flujos críticos del FP:
            </p>
            <CodeBlockWithCopy cmd={devCmd} ariaLabel="Copiar npm run dev" />

            <p className="text-xs text-default-500">
              Smoke test HTTP desde otra terminal — no debe devolver error:
            </p>
            <CodeBlockWithCopy
              cmd={smokeCmd}
              ariaLabel="Copiar smoke test curl"
            />

            <ul className="text-xs text-default-600 list-disc pl-5 space-y-0.5 mt-1">
              <li>
                Consola del navegador sin errores rojos y sin{" "}
                <code>404</code> de assets.
              </li>
              <li>
                Login, permisos y llamadas al backend funcionan como esperás.
              </li>
              <li>
                Si algo falla, fixealo, commiteá y recién ahí pasás al paso 3.
              </li>
            </ul>
          </Step>

          <Divider />

          <Step n={3} title="Exportá credenciales para el registry">
            <p className="text-xs text-default-500">
              El script hace <code>docker login</code> con estas dos env vars.
              El bearer SSO no sirve como password (expira en horas) — usá el
              token del paso 1.
            </p>
            <CodeBlockWithCopy
              cmd={exportCredsCmd}
              ariaLabel="Copiar export de credenciales"
            />
            <p className="text-xs text-default-500">
              Podés dejarlas en tu shell (persisten mientras la sesión esté
              abierta). Si ya te logueaste antes contra el registry, el script
              reusa la sesión y las env vars son opcionales.
            </p>
          </Step>

          <Divider />

          <Step n={4} title="Publicá con el script canónico">
            <p className="text-xs text-default-500">
              Un solo comando: valida (working tree limpio, submódulos fijados,
              HEAD pusheado a origin), buildea con el plugin de runtime{" "}
              <code>config.js</code>, hace login y push. Elegís qué default
              hornear en la imagen — <code>sbx</code> para sandbox,{" "}
              <code>prd</code> para producción. El{" "}
              <code>-e SBX=true|false</code> de runtime siempre gana sobre el
              default.
            </p>

            <p className="text-xs text-default-500 mt-2">
              Sandbox (default horneado <code>SBX=true</code>, sufijo{" "}
              <code>-sbx</code>):
            </p>
            <CodeBlockWithCopy
              cmd={publishSbxCmd}
              ariaLabel="Copiar publicar sandbox"
            />

            <p className="text-xs text-default-500">
              Producción (default horneado <code>SBX=false</code>, sufijo{" "}
              <code>-prd</code>):
            </p>
            <CodeBlockWithCopy
              cmd={publishPrdCmd}
              ariaLabel="Copiar publicar producción"
            />

            <div className="rounded-md border border-danger-200 bg-danger-50 px-3 py-2 flex items-start gap-2 mt-2">
              <AlertTriangle
                size={14}
                className="text-danger-600 shrink-0 mt-0.5"
              />
              <p className="text-xs text-danger-700">
                Nunca hagas <code>docker build</code> directo contra el{" "}
                <code>Dockerfile</code> del repo: se saltea el plugin de
                runtime config y la imagen arranca sin{" "}
                <code>/usr/share/nginx/html/config.js</code> (entrypoint
                falla). El script es la única vía soportada.
              </p>
            </div>
          </Step>

          <Divider />

          <Step n={5} title="Confirmá con la imagen publicada">
            <p className="text-xs text-default-500">
              Opcional pero recomendado: corré el tag que acabás de publicar
              para confirmar que el bundle real (con el{" "}
              <code>config.js</code> generado por el plugin) arranca. El
              default horneado se aplica sin pasar <code>-e SBX</code>.
            </p>
            <CodeBlockWithCopy
              cmd={runPublishedCmd}
              ariaLabel="Copiar docker run de la imagen publicada"
            />
            <p className="text-xs text-default-500">
              Si algo se rompió, promoveé un tag anterior desde Prod/FE (queda
              pinned) mientras arreglás el fix y publicás una version nueva.
            </p>
          </Step>

          <Divider />

          <Step n={6} title="Retención automática">
            <div className="flex items-start gap-2">
              <Chip size="sm" variant="flat" color="warning">
                cron
              </Chip>
              <p className="text-xs text-default-600">
                El registry conserva los <b>5 tags más nuevos</b> por repo — el
                resto se limpia periódicamente. Si necesitás preservar una
                version histórica, promovela a prod primero (queda pinned).
              </p>
            </div>
          </Step>

          <Divider />

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-xs text-default-500">
              ¿Más detalle? Ver el workflow completo en la doc del MCP.
            </p>
            <Button
              as="a"
              href={WORKFLOW_DOC_URL}
              target="_blank"
              rel="noreferrer"
              size="sm"
              variant="light"
              color="primary"
              endContent={<ExternalLink size={12} />}
            >
              fe_registry_push
            </Button>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button size="sm" variant="light" onPress={onClose}>
            Cerrar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function Step({
  n,
  title,
  done,
  children,
}: {
  n: number;
  title: string;
  done?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center gap-2">
        <span
          className={[
            "flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-semibold flex-shrink-0",
            done
              ? "bg-success-100 text-success-700 border border-success-200"
              : "bg-primary-100 text-primary-700 border border-primary-200",
          ].join(" ")}
          aria-label={`Paso ${n}${done ? " (listo)" : ""}`}
        >
          {done ? <CheckCircle2 size={12} /> : n}
        </span>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </div>
      <div className="pl-7 space-y-2">{children}</div>
    </section>
  );
}

function TokenStatusBanner({
  loading,
  hasTokens,
  errorNode,
}: {
  loading: boolean;
  hasTokens: boolean;
  errorNode: React.ReactNode;
}) {
  if (loading) {
    return (
      <p className="text-xs text-default-500">Consultando tus tokens…</p>
    );
  }
  if (errorNode) return <>{errorNode}</>;
  if (hasTokens) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-success-200 bg-success-50 px-2.5 py-1.5">
        <CheckCircle2 size={14} className="text-success-600 shrink-0" />
        <p className="text-xs text-success-700">
          Ya tenés un token activo. Saltá al paso 2 y usalo como password.
        </p>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2 rounded-md border border-warning-200 bg-warning-50 px-2.5 py-2">
      <Upload size={14} className="text-warning-600 shrink-0 mt-0.5" />
      <div className="space-y-1">
        <p className="text-xs text-warning-800 font-medium">
          Todavía no tenés ningún token activo.
        </p>
        <p className="text-xs text-warning-700">
          Minteá uno abajo y guardá el plano — se muestra una sola vez.
        </p>
      </div>
    </div>
  );
}
