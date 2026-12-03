#!/usr/bin/env bash
# Solo LEE información del servidor; no instala ni cambia nada.
# Uso: sudo bash verificar.sh

seccion(){ echo; echo "===== $1"; }

seccion "Sistema";      lsb_release -ds 2>/dev/null; df -h / | tail -1
seccion "Node";         command -v node && node -v || echo "no instalado"; ls -d /opt/node* 2>/dev/null
seccion "PM2";          command -v pm2 >/dev/null && pm2 ls || echo "no instalado"
seccion "PostgreSQL";   command -v psql >/dev/null && psql --version || echo "no instalado"; systemctl is-active postgresql 2>/dev/null
seccion "MySQL/MariaDB"; systemctl is-active mysql mariadb 2>/dev/null
seccion "Docker";       command -v docker >/dev/null && docker ps --format '{{.Names}} {{.Ports}}' || echo "no instalado"
seccion "Puertos en uso"; ss -ltnp | awk 'NR==1 || /LISTEN/'
seccion "Apache: sitios"; apache2ctl -S 2>&1
seccion "Apache: módulos proxy/ssl"; apache2ctl -M 2>/dev/null | grep -E 'proxy|ssl|rewrite'
seccion "Apache: rutas /Afiliaciones ya usadas"; grep -rn "Afiliaciones" /etc/apache2/ 2>/dev/null || echo "ninguna"
