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
import { Switch } from "@heroui/switch";
import { AlertTriangle, Rocket, Server, Upload } from "lucide-react";
import { useState } from "react";
import { useWorkspace } from "../../../../../contexts/WorkspaceContext";
import { CodeBlockWithCopy } from "../../../../../components/CodeBlockWithCopy";
import { RegistryTokensSection } from "./RegistryTokensSection";

const REGISTRY_HOST = "registry.local";

type PushEnv = "sbx" | "prd";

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
 *  Post-#2180 fase incremental: switch top-of-modal Sandbox↔Producción
 *  para elegir qué juego de comandos ver. Todos los pasos (build, tag,
 *  verify, run, push) recomputan con el env activo. Reduce ruido
 *  vertical vs mostrar sbx+prd apilados.
 *
 *  Mostramos los comandos crudos (`docker build` / `docker tag` /
 *  `docker run` / `docker push`) paso a paso en vez del script wrapper
 *  `update-fe-image.sh`. Los scripts son un atajo válido — y lo que
 *  Lautaro usa en su día a día — pero acá exponemos el flow manual para
 *  que el operador entienda qué corre en cada paso y pueda desviarse si
 *  lo necesita.
 *
 *  El default SBX (sandbox/producción) se hornea en la imagen vía
 *  `--build-arg DEFAULT_SBX=true|false`. El `-e SBX=true|false` de
 *  runtime siempre gana. El build DEBE usar el `Dockerfile` de
 *  `src/core/docker/` porque el plugin `core-runtime-config` es el que
 *  emite `dist/config.js`: sin ese archivo el entrypoint falla al
 *  arrancar el contenedor.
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

  const [env, setEnv] = useState<PushEnv>("sbx");
  const isProd = env === "prd";

  const localTag = `${webRepo}:local`;
  const registryTag = `${REGISTRY_HOST}/${webRepo}:$(git rev-parse --short HEAD)-${env}`;

  const buildCmd =
    "docker build -f src/core/docker/Dockerfile \\\n" +
    `  --build-arg DEFAULT_SBX=${isProd ? "false" : "true"} \\\n` +
    `  -t ${localTag} .`;
  const tagCmd = `docker tag ${localTag} \\\n  ${registryTag}`;
  const inspectCmd = `docker image inspect ${registryTag} > /dev/null && echo OK`;
  const configJsCheckCmd =
    "docker run --rm --entrypoint sh \\\n" +
    `  ${registryTag} \\\n` +
    "  -c 'ls -la /usr/share/nginx/html/config.js'";
  const runLocalCmd = `docker run --rm -p 8080:80 ${registryTag}`;
  const smokeCmd = "curl -fsS http://localhost:8080/ | head -n 5";
  const loginCmd =
    "export REGISTRY_TOKEN=<pegá-acá-el-token>\n" +
    `echo "$REGISTRY_TOKEN" | docker login ${REGISTRY_HOST} \\\n` +
    `  -u ${userEmail} --password-stdin`;
  const pushCmd = `docker push ${registryTag}`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="3xl"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Upload size={18} className="text-primary shrink-0" />
            <div className="flex flex-col min-w-0">
              <span>Cómo pushear al registry</span>
              <span className="text-xs text-default-500 font-normal truncate">
                FP <code className="font-mono">{fpSlug}</code> ·{" "}
                <code className="font-mono">{REGISTRY_HOST}</code>
              </span>
            </div>
          </div>
          <EnvSwitch env={env} onChange={setEnv} />
        </ModalHeader>
        <ModalBody className="gap-4">
          <RegistryTokensSection
            userEmail={userEmail}
            registryHost={REGISTRY_HOST}
            defaultCollapsed={true}
          />

          <Divider />

          <Step n={1} title="Buildear la imagen" defaultOpen>
            <p className="text-xs text-default-500">
              El build corre <code>npm run build</code> con el plugin{" "}
              <code>core-runtime-config</code>, que emite{" "}
              <code>dist/config.js</code> (sandbox + producción) y lo inyecta
              en el <code>index.html</code>. El bundle no tiene URLs horneadas
              — las lee de <code>window.__ENV__</code> en runtime.
            </p>
            <p className="text-xs text-default-500">
              El <code>--build-arg DEFAULT_SBX={isProd ? "false" : "true"}</code>{" "}
              hornea el entorno{" "}
              <b>{isProd ? "producción" : "sandbox"}</b> como default de la
              imagen: rige cuando el operador no pasa <code>-e SBX</code> al
              correrla.
            </p>
            <CodeBlockWithCopy
              cmd={buildCmd}
              ariaLabel={`Copiar build ${env}`}
            />
            <div className="rounded-md border border-danger-200 bg-danger-50 px-3 py-2 flex items-start gap-2 mt-2">
              <AlertTriangle
                size={14}
                className="text-danger-600 shrink-0 mt-0.5"
              />
              <p className="text-xs text-danger-700">
                Siempre buildeá con el <code>Dockerfile</code> de{" "}
                <code>src/core/docker/</code>. Un build sobre otro Dockerfile
                se saltea el plugin y la imagen arranca sin{" "}
                <code>/usr/share/nginx/html/config.js</code> (entrypoint
                falla).
              </p>
            </div>
          </Step>

          <Divider />

          <Step n={2} title="Crearle el tag para el registry">
            <p className="text-xs text-default-500">
              El tag del registry incluye el <b>short SHA del HEAD</b>{" "}
              (reproducible desde git) y un sufijo{" "}
              <code>-{env}</code> que describe qué default se horneó — así dos
              builds del mismo commit con distinto default no comparten tag.
            </p>
            <CodeBlockWithCopy
              cmd={tagCmd}
              ariaLabel={`Copiar tag ${env}`}
            />
          </Step>

          <Divider />

          <Step n={3} title="Verificar errores">
            <p className="text-xs text-default-500">
              Confirmá que la imagen existe local con el tag esperado:
            </p>
            <CodeBlockWithCopy
              cmd={inspectCmd}
              ariaLabel="Copiar docker image inspect"
            />
            <p className="text-xs text-default-500">
              Y que el plugin generó el <code>config.js</code> dentro del
              bundle — sin este archivo el entrypoint falla al arrancar:
            </p>
            <CodeBlockWithCopy
              cmd={configJsCheckCmd}
              ariaLabel="Copiar chequeo de config.js"
            />
            <p className="text-xs text-default-500">
              Si <code>config.js</code> no aparece, la imagen está rota — no
              pases al paso siguiente.
            </p>
          </Step>

          <Divider />

          <Step n={4} title="Probarla a nivel local">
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
                  imagen local y andá los flujos críticos antes del push.
                </p>
              </div>
            </div>

            <p className="text-xs text-default-500 mt-2">
              Levantá el contenedor local:
            </p>
            <CodeBlockWithCopy
              cmd={runLocalCmd}
              ariaLabel="Copiar docker run local"
            />

            <p className="text-xs text-default-500">
              Desde otra terminal, smoke test HTTP — no debe devolver error:
            </p>
            <CodeBlockWithCopy
              cmd={smokeCmd}
              ariaLabel="Copiar smoke test curl"
            />

            <ul className="text-xs text-default-600 list-disc pl-5 space-y-0.5 mt-1">
              <li>
                Navegá <code>http://localhost:8080</code> y andá los flujos
                críticos del FP.
              </li>
              <li>
                Consola del navegador sin errores rojos y sin{" "}
                <code>404</code> de assets.
              </li>
              <li>
                Login, permisos y llamadas al backend funcionan como esperás.
              </li>
              <li>
                Si algo falla, corregí, buildeá de nuevo (paso 1) y volvé a
                este paso antes de pushear.
              </li>
            </ul>
          </Step>

          <Divider />

          <Step n={5} title="Pushearla una vez esté todo OK">
            <p className="text-xs text-default-500">
              Login contra el registry usando el token del prerrequisito. El
              bearer SSO no sirve como password (expira en horas):
            </p>
            <CodeBlockWithCopy
              cmd={loginCmd}
              ariaLabel="Copiar docker login"
            />
            <p className="text-xs text-default-500">
              Push del tag que creaste en el paso 2:
            </p>
            <CodeBlockWithCopy cmd={pushCmd} ariaLabel="Copiar docker push" />
            <p className="text-xs text-default-500">
              Si ya te logueaste antes contra el registry, docker reusa la
              sesión de <code>~/.docker/config.json</code> y el paso de login
              es opcional.
            </p>
          </Step>
        </ModalBody>
        <ModalFooter className="items-center gap-3">
          <div className="flex items-start gap-2 flex-1 min-w-0">
            <Chip size="sm" variant="flat" color="warning">
              retención
            </Chip>
            <p className="text-xs text-default-600">
              El registry conserva los <b>5 tags más nuevos</b> por repo — el
              resto se limpia periódicamente. Si necesitás preservar una
              version histórica, promovela a prod primero (queda pinned).
            </p>
          </div>
          <Button size="sm" variant="light" onPress={onClose} className="shrink-0">
            Cerrar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** Switch top-of-modal para alternar entre juego de comandos Sandbox y
 *  Producción. El label del lado activo se pinta con el color del env
 *  (secondary=sbx, success=prd) para dar señal visual sin necesidad de leer
 *  el estado del switch. */
function EnvSwitch({
  env,
  onChange,
}: {
  env: PushEnv;
  onChange: (next: PushEnv) => void;
}) {
  const isProd = env === "prd";
  return (
    <div className="flex items-center gap-2 shrink-0">
      <span
        className={[
          "inline-flex items-center gap-1 text-xs font-semibold",
          !isProd ? "text-secondary-700" : "text-default-400",
        ].join(" ")}
      >
        <Server size={12} />
        Sandbox
      </span>
      <Switch
        size="sm"
        color="success"
        isSelected={isProd}
        onValueChange={(v) => onChange(v ? "prd" : "sbx")}
        aria-label="Alternar comandos entre Sandbox y Producción"
      />
      <span
        className={[
          "inline-flex items-center gap-1 text-xs font-semibold",
          isProd ? "text-success-700" : "text-default-400",
        ].join(" ")}
      >
        <Rocket size={12} />
        Producción
      </span>
    </div>
  );
}

function Step({
  n,
  title,
  defaultOpen = true,
  children,
}: {
  n: number;
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = `step-${n}-body`;
  return (
    <section className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex items-center justify-between gap-2 w-full text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-semibold flex-shrink-0 bg-primary-100 text-primary-700 border border-primary-200"
            aria-label={`Paso ${n}`}
          >
            {n}
          </span>
          <h3 className="text-sm font-semibold text-foreground truncate">
            {title}
          </h3>
        </div>
        <span className="text-xs text-default-500 shrink-0">
          {open ? "colapsar" : "expandir"}
        </span>
      </button>
      {open && (
        <div id={bodyId} className="pl-7 space-y-2">
          {children}
        </div>
      )}
    </section>
  );
}
