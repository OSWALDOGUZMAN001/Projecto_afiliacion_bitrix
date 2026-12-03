# Despliegue en el servidor (Ubuntu Server 24.04 + Apache compartido)

El servidor ya tiene otros proyectos (por ejemplo `integra.comfacundi.com.co/Contratos/`).
Esta instalación **no los toca**:

| Qué | Cómo se evita afectar lo existente |
|---|---|
| Apache | No se crea un sitio nuevo ni se desactiva ninguno. Se agregan 2 rutas (`/Afiliaciones` y `/Afiliaciones/api`) dentro del sitio que ya existe. |
| Node.js | Se instala aparte en `/opt/node22`. El Node del sistema (si otros proyectos lo usan) no cambia. |
| PostgreSQL | Si ya está instalado, solo se crea una base y un usuario nuevos. No se reinstala. |
| Puerto | El backend usa `127.0.0.1:3000` (solo visible dentro del servidor). Si 3000 está ocupado, se usa otro. |
| Paquetes | No se ejecuta `apt upgrade`. |

```
https://integra.comfacundi.com.co/Afiliaciones/       ► /opt/afiliaciones-bitrix/dist
https://integra.comfacundi.com.co/Afiliaciones/api    ► Node 127.0.0.1:3000 ► PostgreSQL / Bitrix24
```

El equipo local sigue funcionando igual (`npm run dev` + backend en `localhost:3000`).

---

## 0. Revisar el servidor antes de instalar (no cambia nada)

```bash
curl -fsSL https://raw.githubusercontent.com/OSWALDOGUZMAN001/projecto_afiliacion_bitrix/master/deploy/verificar.sh -o /tmp/verificar.sh
sudo bash /tmp/verificar.sh
```

Fíjese en:

- **Puertos en uso**: si aparece `:3000`, elija otro libre (ej. `3010`) para `PORT` (paso 4) y para
  `afiliaciones-apache.conf`.
- **PostgreSQL**: si dice "no instalado", se instala en el paso 1. Si ya está, se usa el mismo.
  Si aparece `:5432` ocupado por Docker u otro programa, avise antes de seguir.
- **Apache: sitios**: busque el archivo del sitio `integra.comfacundi.com.co`
  (ej. `/etc/apache2/sites-enabled/integra-le-ssl.conf:1`). Ahí se agrega el Include (paso 7).
- **Rutas /Afiliaciones ya usadas**: debe decir "ninguna".

## 1. Paquetes

```bash
sudo apt update
sudo apt install -y git curl xz-utils

# Solo si el paso 0 dijo que PostgreSQL no está instalado:
sudo apt install -y postgresql

# Node 22 solo para este proyecto, en /opt/node22 (no reemplaza el Node del sistema)
curl -fsSL https://nodejs.org/dist/v22.12.0/node-v22.12.0-linux-x64.tar.xz -o /tmp/node22.tar.xz
sudo mkdir -p /opt/node22
sudo tar -xJf /tmp/node22.tar.xz -C /opt/node22 --strip-components=1
/opt/node22/bin/node -v          # v22.12.0

# Módulos de Apache para reenviar /api (si ya estaban activos no pasa nada)
sudo a2enmod proxy proxy_http alias
```

## 2. Base de datos

Cambie `CLAVE_SEGURA` por una contraseña propia (sin `@ : / # ?`).

```bash
sudo -u postgres psql -c "CREATE USER afiliaciones WITH PASSWORD 'CLAVE_SEGURA';"
sudo -u postgres psql -c "CREATE DATABASE afiliaciones OWNER afiliaciones;"
```

## 3. Usuario y código

```bash
sudo useradd --system --create-home --home-dir /home/afiliaciones --shell /bin/bash afiliaciones
sudo mkdir -p /opt/afiliaciones-bitrix
sudo chown afiliaciones: /opt/afiliaciones-bitrix

sudo -u afiliaciones -H git clone https://github.com/OSWALDOGUZMAN001/projecto_afiliacion_bitrix.git /opt/afiliaciones-bitrix
```

## 4. Configuración del backend (`backend/.env`)

Aquí va el webhook de Bitrix. Este archivo **no** se sube a GitHub.

```bash
sudo -u afiliaciones nano /opt/afiliaciones-bitrix/backend/.env
```

```
DATABASE_URL="postgresql://afiliaciones:CLAVE_SEGURA@localhost:5432/afiliaciones"
BITRIX_WEBHOOK="https://comfacundi.bitrix24.es/rest/USUARIO/TOKEN/"
HOST="127.0.0.1"
PORT=3000
```

```bash
sudo chmod 600 /opt/afiliaciones-bitrix/backend/.env
```

## 5. Servicio del backend

```bash
sudo cp /opt/afiliaciones-bitrix/deploy/afiliaciones-backend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable afiliaciones-backend
```

## 6. Instalar, compilar y arrancar

```bash
sudo bash /opt/afiliaciones-bitrix/deploy/actualizar.sh
cd /opt/afiliaciones-bitrix/backend && sudo -u afiliaciones -H env PATH=/opt/node22/bin:$PATH npm run seed
```

El seed carga los asesores (solo la primera vez; si va a pasar los datos del local, vea el punto 9).

## 7. Agregar las rutas al sitio de Apache existente

1. Copia de seguridad del archivo del sitio (el que vio en el paso 0):

   ```bash
   sudo cp /etc/apache2/sites-available/ARCHIVO.conf /root/ARCHIVO.conf.respaldo
   ```

2. Ábralo y, **dentro** de `<VirtualHost ...>` (en el de `:443` y, si existe, también en el de `:80`),
   agregue esta línea. Si el bloque ya tiene un `ProxyPass /`, póngala **antes**:

   ```apache
   Include /opt/afiliaciones-bitrix/deploy/afiliaciones-apache.conf
   ```

3. Validar y recargar (recargar no corta las conexiones de los otros proyectos):

   ```bash
   sudo apache2ctl configtest      # debe decir: Syntax OK
   sudo systemctl reload apache2
   ```

   Si `configtest` muestra un error, **no recargue**: quite la línea o restaure el respaldo.

## 8. Comprobar

```bash
curl http://127.0.0.1:3000/                    # {"status":"API funcionando",...}
curl "https://integra.comfacundi.com.co/Afiliaciones/api/companies/resumen?base=CCB-MAILING"
```

En el navegador: `https://integra.comfacundi.com.co/Afiliaciones/`
Y confirme que los otros proyectos (ej. `/Contratos/`) siguen abriendo.

Registros del backend:

```bash
sudo journalctl -u afiliaciones-backend -f
```

---

## 9. (Opcional) Pasar al servidor lo que ya se cargó en el local

El servidor y el local tienen **bases de datos distintas**: un NIT cargado desde el local
no aparece como duplicado en el servidor. Al terminar la aceptación, pase los datos del
local al servidor y desde ahí trabaje solo en el servidor.

En el PC con Windows (PowerShell, con Docker encendido):

```powershell
docker exec afiliaciones-db pg_dump -U admin -d afiliaciones --data-only --no-owner --exclude-table=_prisma_migrations -f /tmp/datos.sql
docker cp afiliaciones-db:/tmp/datos.sql .
scp -P 9045 datos.sql USUARIO@192.160.1.77:/tmp/     # SSH del servidor en el puerto 9045
```

En el servidor (tablas ya creadas en el paso 6; si ya corrió el seed, primero
`sudo -u postgres psql -d afiliaciones -c 'TRUNCATE "Asesor","Empresa","Carga" CASCADE;'`):

```bash
sudo -u postgres psql -d afiliaciones -v ON_ERROR_STOP=1 -c 'SET session_replication_role = replica;' -f /tmp/datos.sql
rm /tmp/datos.sql
```

---

## Actualizar después de cambios

```bash
sudo bash /opt/afiliaciones-bitrix/deploy/actualizar.sh                         # rama master
sudo bash /opt/afiliaciones-bitrix/deploy/actualizar.sh importacion-asesores    # otra rama
```

## Quitarlo por completo (sin afectar lo demás)

```bash
# Quitar la línea Include del sitio de Apache, luego:
sudo apache2ctl configtest && sudo systemctl reload apache2
sudo systemctl disable --now afiliaciones-backend
sudo rm /etc/systemd/system/afiliaciones-backend.service
sudo -u postgres psql -c "DROP DATABASE afiliaciones;" -c "DROP USER afiliaciones;"
sudo rm -rf /opt/afiliaciones-bitrix /opt/node22
sudo userdel -r afiliaciones
```
