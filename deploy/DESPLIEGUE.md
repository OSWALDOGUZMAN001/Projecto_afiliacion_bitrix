# Despliegue en el servidor (Ubuntu Server 24.04 + Apache + MariaDB)

Servidor `integra.comfacundi.com.co` (192.160.1.77, SSH en el puerto 9045).
Ya tiene otros proyectos (GLPI, `/Contratos/`, `/Gestionhoras/`, `/MercurioApi/`).
Esta instalación **no los toca**:

| Qué | Cómo se evita afectar lo existente |
|---|---|
| Apache | No se crea un sitio nuevo ni se desactiva ninguno. Se agregan 2 rutas (`/Afiliaciones` y `/Afiliaciones/api`) dentro de `00-integra.conf`. |
| Node.js | Se instala aparte en `/opt/node22`. No reemplaza ningún Node del sistema. |
| MariaDB | Se usa el MariaDB que ya está instalado: solo se crea una base `afiliaciones` y un usuario propio con permisos únicamente sobre esa base. No se tocan las bases de los otros proyectos. |
| Puerto | El backend usa `127.0.0.1:3000` (solo visible dentro del servidor). |
| Paquetes | No se ejecuta `apt upgrade`. |

```
https://integra.comfacundi.com.co/Afiliaciones/       ► /opt/afiliaciones-bitrix/dist
https://integra.comfacundi.com.co/Afiliaciones/api    ► Node 127.0.0.1:3000 ► MariaDB / Bitrix24
```

El equipo local sigue funcionando igual, con PostgreSQL en Docker
(`npm run dev` + backend en `localhost:3000`). El servidor usa el esquema
`backend/prisma/mariadb/schema.prisma`; `actualizar.sh` lo elige solo cuando
`DATABASE_URL` empieza por `mysql://`.

Los comandos se ejecutan en el servidor como root (o con `sudo`).

---

## 0. Revisar el servidor antes de instalar (no cambia nada)

```bash
curl -fsSL https://raw.githubusercontent.com/OSWALDOGUZMAN001/projecto_afiliacion_bitrix/importacion-asesores/deploy/verificar.sh -o /tmp/verificar.sh
sudo bash /tmp/verificar.sh
```

- **Puertos en uso**: si aparece `:3000`, use otro libre (ej. `3010`) en `PORT` (paso 4) y en
  `deploy/afiliaciones-apache.conf`.
- **Rutas /Afiliaciones ya usadas**: debe decir "ninguna".

## 1. Paquetes y Node

```bash
apt update
apt install -y git curl xz-utils

# Node 22 solo para este proyecto, en /opt/node22
curl -fsSL https://nodejs.org/dist/v22.23.5/node-v22.23.5-linux-x64.tar.xz -o /tmp/node22.tar.xz
mkdir -p /opt/node22
tar -xJf /tmp/node22.tar.xz -C /opt/node22 --strip-components=1
/opt/node22/bin/node -v          # v22.23.5

# Módulos de Apache para reenviar /api (no recarga Apache todavía)
a2enmod proxy proxy_http alias
```

## 2. Base de datos en el MariaDB existente

Cambie `CLAVE_SEGURA` por una contraseña propia (sin `@ : / # ? '`).

```bash
mysql -e "CREATE DATABASE afiliaciones CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -e "CREATE USER 'afiliaciones'@'localhost' IDENTIFIED BY 'CLAVE_SEGURA';"
mysql -e "GRANT ALL PRIVILEGES ON afiliaciones.* TO 'afiliaciones'@'localhost'; FLUSH PRIVILEGES;"
```

Si `mysql` pide contraseña o dice "Access denied", use `mysql -u root -p -e "..."`
con la clave de root de MariaDB.

El usuario `afiliaciones` solo puede entrar desde el propio servidor (`localhost`) y solo
ve la base `afiliaciones`.

## 3. Usuario del sistema y código

```bash
useradd --system --create-home --home-dir /home/afiliaciones --shell /bin/bash afiliaciones
mkdir -p /opt/afiliaciones-bitrix
chown afiliaciones: /opt/afiliaciones-bitrix

sudo -u afiliaciones -H git clone -b importacion-asesores https://github.com/OSWALDOGUZMAN001/projecto_afiliacion_bitrix.git /opt/afiliaciones-bitrix
```

## 4. Configuración del backend (`backend/.env`)

Aquí va el webhook de Bitrix. Este archivo **no** se sube a GitHub.

```bash
sudo -u afiliaciones nano /opt/afiliaciones-bitrix/backend/.env
```

```
DATABASE_URL="mysql://afiliaciones:CLAVE_SEGURA@localhost:3306/afiliaciones"
BITRIX_WEBHOOK="https://comfacundi.bitrix24.es/rest/USUARIO/TOKEN/"
HOST="127.0.0.1"
PORT=3000
```

```bash
chmod 600 /opt/afiliaciones-bitrix/backend/.env
```

## 5. Servicio del backend

```bash
cp /opt/afiliaciones-bitrix/deploy/afiliaciones-backend.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable afiliaciones-backend
```

## 6. Instalar, compilar y arrancar

```bash
bash /opt/afiliaciones-bitrix/deploy/actualizar.sh importacion-asesores
```

Debe mostrar `Esquema: prisma/mariadb/schema.prisma` y terminar con el backend `active (running)`.

Cargue los asesores (si va a pasar los datos del local con el punto 9, puede omitirlo):

```bash
cd /opt/afiliaciones-bitrix/backend && sudo -u afiliaciones -H env PATH=/opt/node22/bin:$PATH npm run seed
curl http://127.0.0.1:3000/          # {"status":"API funcionando",...}
```

## 7. Agregar las rutas a `00-integra.conf`

Solo en el bloque `:443` (el `:80` únicamente redirige a https).

```bash
# Respaldo
cp -L /etc/apache2/sites-enabled/00-integra.conf /root/00-integra.conf.respaldo

# Agrega el Include antes de "SSLEngine on" (solo existe en el bloque :443)
sed -i --follow-symlinks '/^\s*SSLEngine on/i\    Include /opt/afiliaciones-bitrix/deploy/afiliaciones-apache.conf\n' /etc/apache2/sites-enabled/00-integra.conf

grep -n "Include\|SSLEngine" /etc/apache2/sites-enabled/00-integra.conf
apache2ctl configtest            # debe decir: Syntax OK
```

Solo si dice **Syntax OK**:

```bash
systemctl reload apache2         # no corta las conexiones de los otros proyectos
```

Si sale un error, **no recargue** y restaure el respaldo:

```bash
cp /root/00-integra.conf.respaldo "$(readlink -f /etc/apache2/sites-enabled/00-integra.conf)"
```

## 8. Comprobar

- `https://integra.comfacundi.com.co/Afiliaciones/`
- Que GLPI y `https://integra.comfacundi.com.co/Contratos/` sigan abriendo.

Registros del backend:

```bash
journalctl -u afiliaciones-backend -n 50
journalctl -u afiliaciones-backend -f      # en vivo
```

---

## 9. (Opcional) Pasar al servidor lo que ya se cargó en el local

El servidor y el local tienen **bases de datos distintas**: un NIT cargado desde el local
no aparece como duplicado en el servidor. Al terminar la aceptación, pase los datos del
local al servidor y desde ahí trabaje solo en el servidor.

Los scripts copian asesores, cargas y empresas entre motores distintos
(PostgreSQL local → MariaDB servidor). Se pueden correr dos veces: lo que ya existe se omite.

En el PC con Windows (carpeta `backend`, con Docker encendido):

```powershell
npm run exportar
scp -P 9045 datos-afiliaciones.json USUARIO@192.160.1.77:/tmp/
del datos-afiliaciones.json
```

En el servidor:

```bash
cd /opt/afiliaciones-bitrix/backend
cp /tmp/datos-afiliaciones.json . && chown afiliaciones: datos-afiliaciones.json
sudo -u afiliaciones -H env PATH=/opt/node22/bin:$PATH npm run importar -- datos-afiliaciones.json
rm datos-afiliaciones.json /tmp/datos-afiliaciones.json
```

El archivo tiene datos de empresas: bórrelo después de importar (no se sube a GitHub).

---

## Actualizar después de cambios

```bash
bash /opt/afiliaciones-bitrix/deploy/actualizar.sh importacion-asesores   # mientras no se fusione a master
bash /opt/afiliaciones-bitrix/deploy/actualizar.sh                        # después: rama master
```

## Copia de seguridad de la base

```bash
mysqldump --single-transaction afiliaciones > /root/afiliaciones-$(date +%F).sql
```

## Quitarlo por completo (sin afectar lo demás)

```bash
# Quitar la línea Include de 00-integra.conf, luego:
apache2ctl configtest && systemctl reload apache2
systemctl disable --now afiliaciones-backend
rm /etc/systemd/system/afiliaciones-backend.service
mysql -e "DROP DATABASE afiliaciones; DROP USER 'afiliaciones'@'localhost';"
rm -rf /opt/afiliaciones-bitrix /opt/node22
userdel -r afiliaciones
```

## Archivos grandes (miles de registros)

- La carga se procesa **en segundo plano en el servidor**: la página puede
  cerrarse o recargarse; al volver a abrirla se ve el avance. Hay un botón
  **Detener carga** (lo ya creado se conserva).
- Solo se procesa **una carga a la vez** (para no pasar el límite de llamadas
  de Bitrix). Si se intenta otra, la página avisa cuál está en curso.
- Bitrix permite unas 2 llamadas por segundo y cada registro usa unas 4
  (buscar empresa, buscar contacto, crearlos y crear el elemento): cuente
  **unos 2 segundos por registro** (8.000 registros ≈ 4 a 5 horas). Si Bitrix
  responde "límite de llamadas", el backend espera y reintenta solo.
- **No reinicie el backend** (`systemctl restart afiliaciones-backend` ni
  `actualizar.sh`) mientras haya una carga: se detendría. Si pasa, suba el
  mismo archivo otra vez: los NIT ya creados salen como duplicados y sigue con
  los que faltan.
- Límite del archivo: 60 MB (Apache `LimitRequestBody` y Fastify `bodyLimit`).
  Si cambia `deploy/afiliaciones-apache.conf`, ejecute
  `apache2ctl configtest && systemctl reload apache2`.
- Para ver cada registro enviado a Bitrix en el log, agregue `BITRIX_DEBUG=1`
  en `backend/.env` y reinicie el backend (por defecto no se registra, para no
  llenar el log en cargas grandes).
