export const boards = [
  {
    id: "redisenio",
    name: "Rediseño web",
    description: "Una web más clara, útil y fácil de recorrer.",
    color: "lilac",
    tasks: 9,
    completed: 3,
  },
  {
    id: "personal",
    name: "Proyecto personal",
    description: "Ideas y próximos pasos para mi estudio.",
    color: "green",
    tasks: 6,
    completed: 2,
  },
  {
    id: "lecturas",
    name: "Lecturas pendientes",
    description: "Libros, artículos y notas para volver a ellos.",
    color: "ochre",
    tasks: 5,
    completed: 1,
  },
];

export const columns = [
  {
    id: "todo",
    name: "Por hacer",
    color: "gray",
    tasks: [
      {
        id: "WEB-07",
        title: "Diseñar navegación principal",
        description: "Simplificar el menú y los accesos clave.",
        priority: "Alta",
        dueDate: "10 nov",
      },
      {
        id: "WEB-08",
        title: "Definir contenidos de servicios",
        description: "Revisar textos y llamadas a la acción.",
        priority: "Media",
        dueDate: "12 nov",
      },
      {
        id: "WEB-09",
        title: "Revisar versión móvil",
        description: "Comprobar espacios y legibilidad.",
        priority: "Baja",
        dueDate: "13 nov",
      },
    ],
  },
  {
    id: "doing",
    name: "En progreso",
    color: "purple",
    tasks: [
      {
        id: "WEB-04",
        title: "Diseñar página de inicio",
        description: "Preparar la propuesta visual en escritorio.",
        priority: "Alta",
        dueDate: "Hoy, 6 nov",
      },
      {
        id: "WEB-05",
        title: "Implementar componentes",
        description: "Botones, campos y tarjetas reutilizables.",
        priority: "Media",
        dueDate: "9 nov",
      },
      {
        id: "WEB-06",
        title: "Preparar prototipo navegable",
        description: "Conectar las pantallas principales.",
        priority: "Media",
        dueDate: "11 nov",
      },
    ],
  },
  {
    id: "done",
    name: "Hecho",
    color: "green",
    tasks: [
      {
        id: "WEB-01",
        title: "Auditar la web actual",
        description: "Detectar mejoras de contenido y estructura.",
        priority: "Media",
        dueDate: "3 nov",
      },
      {
        id: "WEB-02",
        title: "Definir estructura del sitio",
        description: "Organizar las páginas y su jerarquía.",
        priority: "Alta",
        dueDate: "4 nov",
      },
      {
        id: "WEB-03",
        title: "Recopilar referencias visuales",
        description: "Seleccionar ejemplos y dirección visual.",
        priority: "Baja",
        dueDate: "2 nov",
      },
    ],
  },
];
