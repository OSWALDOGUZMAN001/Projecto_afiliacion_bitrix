/*
MAPEO COLUMNAS EXCEL/CSV -> CAMPOS SPA FIDELIZACION (BITRIX)
Fuente: listado "CAMPOS A CAPTURAR" (EXCEL MENSUAL/PROPIAS -> BITRIX)

clave:   nombre interno usado en el backend
alias:   nombres de columna aceptados
         (se comparan sin tildes, mayusculas ni signos; "_" cuenta como espacio)
bitrix:  codigo del campo en el SPA (camposSpa.json)
         null = no se envia como campo personalizado
*/


// Destino de los registros: SPA FIDELIZACIÓN, pipeline AFILIACIONES
// https://comfacundi.bitrix24.es/crm/type/163/kanban/category/43/
export const DESTINO_BITRIX = {
    entityTypeId:163,
    categoryId:43
};


export const MAPEO_CAMPOS = [

    {
        clave:"nit",
        alias:[ "identificacion", "nit" ],
        // (AFI) NIT
        bitrix:"UF_CRM_6_1794494119057"
    },

    {
        clave:"razonSocial",
        alias:[ "razon social" ],
        // Nombre del elemento (title)
        bitrix:null
    },

    {
        clave:"direccion",
        alias:[ "direccion" ],
        // (AFI) Dirección principal
        bitrix:"UF_CRM_6_1794494285750"
    },

    {
        clave:"ciudad",
        alias:[ "ciudad mpio", "ciudad o municipio", "ciudad", "municipio" ],
        // (AFI) Ciudad o Municipio (lista)
        bitrix:"UF_CRM_6_1794495336213"
    },

    {
        clave:"barrio",
        alias:[ "barrio", "barrio o vereda" ],
        // (AFI) Barrio o vereda
        bitrix:"UF_CRM_6_1794501758286"
    },

    {
        clave:"localidad",
        alias:[ "localidad" ],
        // (AFI) Localidades de Bogotá (lista)
        bitrix:"UF_CRM_6_1794500720090"
    },

    {
        clave:"celular",
        alias:[ "celular" ],
        // (AFI) Celular
        bitrix:"UF_CRM_6_1794505741836"
    },

    {
        clave:"telefono1",
        alias:[ "telefono1", "telefono 1" ],
        // (AFI) Teléfono
        bitrix:"UF_CRM_6_1794505812045"
    },

    {
        clave:"telefono2",
        alias:[ "telefono2", "telefono 2" ],
        // (AFI) Teléfono 2
        bitrix:"UF_CRM_6_1794505862228"
    },

    {
        clave:"telefono3",
        alias:[ "telefono3", "telefono 3" ],
        // Celular Empresa No.1
        bitrix:"UF_CRM_1743690121"
    },

    {
        clave:"email",
        alias:[ "e mail", "correo electronico", "correo", "email" ],
        // (AFI) correo electrónico representante legal
        bitrix:"UF_CRM_6_1794505610716"
    },

    {
        clave:"codigoCiiu",
        alias:[ "ciiu", "codigo ciiu" ],
        // (AFI) Código CIIU
        bitrix:"UF_CRM_6_1794501787682"
    },

    {
        clave:"actividadEconomica",
        // Descripcion_CIIU (base propia) / Actividad Económica (mailing)
        alias:[ "descripcion ciiu", "actividad economica" ],
        // (AFI) Actividad Económica
        bitrix:"UF_CRM_6_1794501872399"
    },

    {
        clave:"trabajadores",
        alias:[ "personal", "cantidad personal", "trabajadores" ],
        // (AFI) Número de trabajadores
        bitrix:"UF_CRM_6_1794501936811"
    },

    {
        clave:"tipoDocumentoRepLegal",
        alias:[ "tipo id represe legal", "tipo identificacion rep legal" ],
        // (AFI) Tipo de documento del representante legal (lista)
        bitrix:"UF_CRM_6_1794503860870"
    },

    {
        clave:"documentoRepLegal",
        alias:[ "id represe legal", "numero identificacion rep legal" ],
        // (AFI) # documento representante legal
        bitrix:"UF_CRM_6_1794503998783"
    },

    {
        clave:"representanteLegal",
        alias:[ "representante legal" ],
        // (AFI) Nombre de representante legal
        bitrix:"UF_CRM_6_1794503584353"
    },

    {
        clave:"asesor",
        alias:[ "asesor", "id asesor", "codigo asesor" ],
        // Nombre o ID del asesor: define el responsable en Bitrix
        bitrix:null
    }

];


// Columnas del formato Cámara de Comercio que se leen pero no se envian a Bitrix
export const COLUMNAS_NO_ENVIAR = [
    "matricula",
    "tipo de identificacion",
    "digito de verificacion",
    "organizacion juridica",
    "categoria",
    "estado matricula",
    "fecha constitucion",
    "fecha matricula",
    "ano matricula",
    "fecha ultima renovacion",
    "ano ultima renovacion",
    "clasificacion",
    "activo total",
    "capital pagado",
    "origen empresa",
    "fecha entrega",
    "fecha actualizacion nit",
    "estado nit"
];


// Abreviaturas de documento -> textos con los que pueden aparecer en la lista de Bitrix
export const SINONIMOS_LISTAS = {
    "c c":[ "cedula de ciudadania", "cedula", "cc" ],
    "c e":[ "cedula de extranjeria", "cedula de extrangeria", "ce" ],
    "p p":[ "pasaporte", "pp" ],
    "t i":[ "tarjeta de identidad", "ti" ],
    "n i t":[ "nit" ],
    "p e p":[ "permiso especial de permanencia", "pep" ],
    "p p t":[ "permiso por proteccion temporal", "ppt" ]
};


/*
Bases de carga. Cada una marca sus registros en Bitrix:
- "Base de datos - Afiliacion" con el nombre de la base
- "(AFI) Origen de la información" con la opcion indicada (ID de la lista)
*/
export const CAMPO_BASE_DATOS = "UF_CRM_1743690427";

export const CAMPO_ORIGEN = "UF_CRM_6_1794502487806";

export const BASES = {

    "CCB-PROPIOS":{
        // 30113 = segunda opción de la lista ("CCB" en el catálogo,
        // se muestra como CCB-PROPIOS en Bitrix)
        origen:"30113"
    },

    "CCB-MAILING":{
        // 30111 = "CCB - Mailing"
        origen:"30111"
    }

};


/*
Grupos de asesores (ID de la tabla Asesor), para las dos bases.
Al subir se elige un grupo y los registros se reparten automáticamente
entre sus asesores, o se elige un asesor específico para toda la carga.
*/
export const GRUPOS_ASESORES = {
    // Paola Garcia, William Quintero, Carlos Casas, Javier Garcia
    "Afiliaciones 1":[ 1, 2, 4, 11 ],
    // Mateo Ardila, Felipe Montenegro, Santiago Valencia, Ivan Gutierrez
    "Afiliaciones 2":[ 7, 8, 10, 12 ]
};


// Opción que reparte entre los asesores de todos los grupos
export const GRUPO_TODOS = "Todas las afiliaciones";


/*
Asesor de respaldo (ID de la tabla Asesor): 13 = Daniel Angel.
- Si al asesor asignado no se le encuentra usuario en Bitrix, la tarjeta,
  la empresa y el contacto quedan con Daniel Angel como responsable
  (el registro se sigue contando para el asesor asignado).
- Si el asesor escrito no está registrado ni existe en Bitrix,
  la carga se asigna a Daniel Angel.
*/
export const ASESOR_RESPALDO_ID = 13;


// (AFI) Asesor: se llena con el nombre del asesor asignado
export const CAMPO_NOMBRE_ASESOR = "UF_CRM_66D62A1EDD402";


// Un registro se excluye si la Identificacion dice "en tramite"
// o si cualquier columna dice "identificacion en tramite"
export const TEXTO_EXCLUSION = "identificacion en tramite";

export const TEXTO_EXCLUSION_NIT = "tramite";
