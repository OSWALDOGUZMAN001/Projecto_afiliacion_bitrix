/*
EMPRESA Y CONTACTO QUE SE CREAN Y VINCULAN A CADA ELEMENTO DEL SPA

campos:    clave interna (de MAPEO_CAMPOS) -> codigo del campo en Bitrix
fijos:     valores que siempre se envian (codigo -> ID de la opcion)
asesor:    campo de texto donde va el nombre del asesor
buscarPor: clave con la que se busca si ya existe (para no duplicar)

Codigos tomados de camposRelacionados.json (Contactos / Empresas).
*/


export const EMPRESA = {

    entidad:"Empresas",

    buscarPor:"nit",

    campos:{
        // Nit Empresa
        nit:"UF_CRM_1669406578530",
        // Razón social
        razonSocial:"UF_CRM_1669406594390",
        // Dirección
        direccion:"UF_CRM_1612140953744",
        // (AFI) Ciudad o municipio (lista)
        ciudad:"UF_CRM_1777407291",
        // (AFI)Barrio o vereda
        barrio:"UF_CRM_6807F9EF377F5",
        // Localidad
        localidad:"UF_CRM_6807F9EF457D4",
        // Actividad Económica
        actividadEconomica:"UF_CRM_1675959554778",
        // # Trabajadores
        trabajadores:"UF_CRM_1608826059",
        // Representante legal - Afiliaciones
        representanteLegal:"UF_CRM_1741903131"
    },

    fijos:{
        // Tipo de Documento = NIT
        UF_CRM_1611776429:"2929",
        // Tipo afiliado = Empresa
        UF_CRM_60058D1518600:"2111"
    },

    // (AFI) Asesor
    asesor:"UF_CRM_6807F9EC8DFDE"

};


export const CONTACTO = {

    entidad:"Contactos",

    buscarPor:"documentoRepLegal",

    campos:{
        // Número de identificación
        documentoRepLegal:"UF_CRM_CONTACT_1741097718644",
        // Tipo de Documento DEF (lista)
        tipoDocumentoRepLegal:"UF_CRM_1608750534"
    },

    fijos:{
        // Tipo afiliado = Empresa
        UF_CRM_60058D13EC027:"2067"
    },

    // (AFI) Asesor
    asesor:"UF_CRM_67C214DE65767"

};


// Cargo del contacto
export const CARGO_CONTACTO = "Representante legal";
