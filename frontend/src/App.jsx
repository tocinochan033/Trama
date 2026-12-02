import { useEffect, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  Eye,
  EyeOff,
  Grip,
  LayoutGrid,
  LockKeyhole,
  LogOut,
  Pencil,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Sprout,
  Trash2,
  X,
} from "lucide-react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  apiRequest,
  clearAuthToken,
  getAuthToken,
  getAuthUser,
  storeAuthToken,
} from "./lib/api.js";
import { filterBoardColumns } from "./lib/board-filters.js";

function Logo({ small = false }) {
  return (
    <Link className={`logo ${small ? "logo-small" : ""}`} to="/boards">
      <span className="logo-mark">Ⅱ</span>
      <span>Trama</span>
    </Link>
  );
}

function MiniBoard() {
  return (
    <div className="mini-board">
      <div className="mini-board-heading">
        <strong>Un poco de orden, cada día.</strong>
        <Ellipsis size={17} />
      </div>
      <div className="mini-columns">
        {["Por hacer", "En progreso", "Hecho"].map((item, index) => (
          <div className="mini-column" key={item}>
            <span className={`mini-dot dot-${index}`} />
            <span className="mini-column-label">{item}</span>
            <div className={`mini-card mini-card-${index}`}>
              <span>{["Dar forma a la idea", "Hacer que suceda", "Celebrar el avance"][index]}</span>
              <i />
            </div>
          </div>
        ))}
      </div>
      <div className="mini-board-hint">
        <Grip size={14} /> Arrastra. Avanza. Repite.
      </div>
    </div>
  );
}

function AuthLayout({ children, register = false }) {
  return (
    <main className="auth-page">
      <section className="auth-story">
        <Logo />
        <div className="story-content">
          <p className="eyebrow light-eyebrow">MENOS RUIDO. MÁS CLARIDAD.</p>
          <h1>Tus ideas, con un lugar para avanzar.</h1>
          <p className="story-copy">
            Organiza tus proyectos, elige qué sigue y disfruta de ver las cosas
            hechas.
          </p>
          <MiniBoard />
        </div>
        <div className="story-footer">
          <span>Un espacio para lo que importa.</span>
          <span>© 2026 Trama</span>
        </div>
      </section>
      <section className="auth-main">
        <div className="auth-topline">
          {register ? "¿Ya tienes una cuenta?" : "¿Es tu primera vez?"}
          <Link to={register ? "/login" : "/register"}>
            {register ? "Iniciar sesión" : "Crear cuenta"} <ArrowRight size={14} />
          </Link>
        </div>
        <div className="auth-form-wrap">{children}</div>
        <div className="auth-footnote">A tu ritmo. Un proyecto a la vez.</div>
      </section>
    </main>
  );
}

function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  return (
    <AuthLayout>
      <p className="eyebrow">CONTINÚA DONDE LO DEJASTE</p>
      <h2>Qué bueno verte de nuevo.</h2>
      <p className="form-subtitle">Tus proyectos te esperan. Vamos paso a paso.</p>
      <form
        className="auth-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setNotice("");
          setLoading(true);
          const form = new FormData(event.currentTarget);
          try {
            const result = await apiRequest("/api/auth/login", {
              method: "POST",
              body: {
                email: form.get("email"),
                password: form.get("password"),
              },
              token: null,
            });
            storeAuthToken(result.token, form.get("remember") === "on", result.user);
            navigate("/boards", { replace: true });
          } catch (error) {
            setNotice(error.message);
          } finally {
            setLoading(false);
          }
        }}
      >
        <label>
          Correo electrónico
          <input name="email" type="email" autoComplete="email" placeholder="lucia.martin@correo.com" required />
        </label>
        <label>
          Contraseña
          <span className="password-input">
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Tu contraseña"
              name="password"
              autoComplete="current-password"
              required
            />
            <button
              className="input-icon"
              type="button"
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>
        <label className="check-label">
          <input name="remember" type="checkbox" defaultChecked />
          <span>Mantener la sesión iniciada</span>
        </label>
        <button className="primary-button wide-button" type="submit" disabled={loading}>
          <ArrowRight size={17} /> {loading ? "Iniciando sesión..." : "Iniciar sesión"}
        </button>
        {notice && <p className="prototype-notice">{notice}</p>}
      </form>
    </AuthLayout>
  );
}

function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  return (
    <AuthLayout register>
      <p className="eyebrow">EMPIEZA CON CLARIDAD</p>
      <h2>Haz espacio a tus ideas.</h2>
      <p className="form-subtitle">Crea tu cuenta y organiza tu primer proyecto.</p>
      <form
        className="auth-form register-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setNotice("");
          setLoading(true);
          const form = new FormData(event.currentTarget);
          try {
            const result = await apiRequest("/api/auth/register", {
              method: "POST",
              body: {
                name: form.get("name"),
                email: form.get("email"),
                password: form.get("password"),
              },
              token: null,
            });
            storeAuthToken(result.token, true, result.user);
            navigate("/boards", { replace: true });
          } catch (error) {
            setNotice(error.message);
          } finally {
            setLoading(false);
          }
        }}
      >
        <label>
          Nombre
          <input name="name" type="text" autoComplete="name" maxLength={100} placeholder="Lucía Martín" required />
        </label>
        <label>
          Correo electrónico
          <input name="email" type="email" autoComplete="email" maxLength={254} placeholder="lucia.martin@correo.com" required />
        </label>
        <label>
          Contraseña
          <span className="password-input">
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Al menos 8 caracteres"
              name="password"
              autoComplete="new-password"
              maxLength={72}
              minLength={8}
              required
            />
            <button
              className="input-icon"
              type="button"
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
          <span className="field-note">Usa al menos 8 caracteres.</span>
        </label>
        <div className="password-strength">
          <span /><span /><span /><i />
          <small>Contraseña segura</small>
        </div>
        <label className="check-label">
          <input type="checkbox" required />
          <span>Acepto los términos de uso y la política de privacidad.</span>
        </label>
        <button className="primary-button wide-button" type="submit" disabled={loading}>
          <ArrowRight size={17} /> {loading ? "Creando cuenta..." : "Crear mi cuenta"}
        </button>
        {notice && <p className="prototype-notice">{notice}</p>}
      </form>
    </AuthLayout>
  );
}

function WorkspaceLayout({ children, activeBoard = null, projectBoards = [] }) {
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState("");
  const user = getAuthUser() ?? { name: "Tu cuenta" };
  const initials = user.name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  async function logout() {
    setLogoutError("");
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
      clearAuthToken();
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(error.message);
    }
  }

  return (
    <div className="workspace">
      <aside className="sidebar">
        <Logo />
        <p className="side-label">ESPACIO PERSONAL</p>
        <Link className="side-link selected" to="/boards">
          <LayoutGrid size={17} /> Mis tableros <span className="side-count">{projectBoards.length}</span>
        </Link>
        <p className="side-label projects-label">MIS PROYECTOS</p>
        <nav className="project-list">
          {projectBoards.map((board, index) => (
            <Link
              className={`project-link ${activeBoard?.id === board.id ? "current" : ""}`}
              key={board.id}
              to={`/boards/${board.id}`}
            >
              <span className={`project-dot ${["lilac", "green", "ochre"][index % 3]}`} />
              {board.name}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-card">
            <LockKeyhole size={17} />
            <strong>Tu espacio, a tu ritmo.</strong>
            <span>Aquí encuentras los tableros que has creado.</span>
          </div>
          <div className="profile">
            <span className="avatar">{initials}</span>
            <span><strong>{user.name}</strong><small>Cuenta personal</small></span>
          </div>
          {logoutError && <p className="logout-error" role="alert">{logoutError}</p>}
          <button className="logout-link" onClick={logout}>
            <LogOut size={17} /> Cerrar sesión
          </button>
        </div>
      </aside>
      <main className="workspace-main">
        <header className="topbar">
          <div className="breadcrumbs">
            <Link to="/boards">Mi espacio</Link>
            <ChevronRight size={15} />
            <span>{activeBoard?.name ?? "Mis tableros"}</span>
          </div>
          <span className="private-badge"><LockKeyhole size={14} /> Solo tú</span>
        </header>
        {children}
      </main>
    </div>
  );
}

function BoardCard({ board, onDelete }) {
  const color = board.color ?? "lilac";
  return (
    <article className="board-card">
      <div className={`board-preview ${color}`}>
        <div className="preview-columns">
          {[0, 1, 2].map((column) => (
            <div key={column}>
              <i />
              <i />
              <i />
            </div>
          ))}
        </div>
      </div>
      <div className="board-card-body">
        <div className="board-card-title">
          <h3>{board.name}</h3>
          <Ellipsis size={18} />
        </div>
        <p>{board.description}</p>
        <div className="board-meta">
          <span>{board.taskCount} tareas · {board.completedCount} completadas</span>
          <small>{new Date(board.createdAt).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}</small>
        </div>
        <div className="board-card-actions">
          <Link to={`/boards/${board.id}`}>Abrir tablero <ArrowRight size={14} /></Link>
          <span>
            <Link className="board-icon-link" to={`/boards/${board.id}/settings`} aria-label={`Gestionar ${board.name}`}><Pencil size={16} /></Link>
            <button className="board-icon-link" type="button" aria-label={`Eliminar ${board.name}`} onClick={() => onDelete(board)}><Trash2 size={16} /></button>
          </span>
        </div>
      </div>
    </article>
  );
}

function BoardsPage() {
  const [notice, setNotice] = useState("");
  const [boardRows, setBoardRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [boardError, setBoardError] = useState("");
  const user = getAuthUser();

  async function deleteBoard(board) {
    if (!window.confirm(`¿Eliminar «${board.name}» y todas sus tareas? Esta acción no se puede deshacer.`)) {
      return;
    }
    setBoardError("");
    try {
      await apiRequest(`/api/boards/${board.id}`, { method: "DELETE" });
      setBoardRows((current) => current.filter((item) => item.id !== board.id));
    } catch (error) {
      setBoardError(error.message);
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest("/api/boards")
      .then(({ boards: result }) => {
        if (active) setBoardRows(result);
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <WorkspaceLayout projectBoards={boardRows}>
      <section className="page-content boards-page">
        <div className="page-heading">
          <div>
            <p className="date-line">Viernes, 6 de noviembre de 2026</p>
            <h1>Mis tableros</h1>
            <p className="muted">Hola, {user?.name ?? "bienvenido/a"}. Dale un poco de orden a lo que tienes en mente.</p>
          </div>
          <button className="primary-button" onClick={() => document.getElementById("new-board-name")?.focus()}>
            <Plus size={18} /> Crear tablero
          </button>
        </div>
        <div className="board-list-heading">
          <strong>Todos mis tableros <span className="count-pill">{boardRows.length}</span></strong>
          <button className="sort-button"><ArrowDownUp size={15} /> Actividad reciente <ChevronDown size={15} /></button>
        </div>
        {loading && <p className="muted" role="status">Cargando tableros...</p>}
        {loadError && <p className="prototype-notice" role="alert">{loadError}</p>}
        {boardError && <p className="prototype-notice" role="alert">{boardError}</p>}
        {!loading && !loadError && boardRows.length > 0 && (
          <div className="board-grid">
            {boardRows.map((board) => <BoardCard board={board} key={board.id} onDelete={deleteBoard} />)}
          </div>
        )}
        {!loading && !loadError && boardRows.length === 0 && (
          <div className="empty-boards">
            <LayoutGrid size={24} />
            <strong>Aún no tienes tableros</strong>
            <span>Crea uno para organizar tu primera tarea.</span>
          </div>
        )}
        <div className="new-board-row">
          <form
            className="new-board-panel"
            onSubmit={async (event) => {
              event.preventDefault();
              setNotice("");
              setSaving(true);
              const formElement = event.currentTarget;
              const form = new FormData(formElement);
              try {
                const result = await apiRequest("/api/boards", {
                  method: "POST",
                  body: {
                    name: form.get("name"),
                    description: form.get("description"),
                  },
                });
                setBoardRows((current) => [
                  { ...result.board, taskCount: 0, completedCount: 0 },
                  ...current,
                ]);
                formElement.reset();
              } catch (error) {
                setNotice(error.message);
              } finally {
                setSaving(false);
              }
            }}
          >
            <h3><span className="outline-plus"><Plus size={15} /></span> Un nuevo comienzo</h3>
            <div className="board-form-fields">
              <label>Nombre del tablero *<input id="new-board-name" name="name" maxLength={100} placeholder="Plan de noviembre" required /></label>
              <label>Descripción · opcional<input name="description" maxLength={1000} placeholder="Objetivos y tareas para este mes" /></label>
            </div>
            <div className="default-columns">Columnas iniciales <span>Por hacer</span><span>En progreso</span><span>Hecho</span></div>
            <div className="new-board-footer">
              <small>Podrás personalizar las columnas después.</small>
              <button className="primary-button" type="submit" disabled={saving}>
                {saving ? "Creando..." : "Crear tablero"}
              </button>
            </div>
            {notice && <p className="prototype-notice">{notice}</p>}
          </form>
          <div className="welcome-note">
            <span className="plant-icon"><Sprout size={19} /></span>
            <h3>Todo gran proyecto empieza con una pequeña tarea.</h3>
            <p>Un tablero para cada proyecto. Añade tus tareas y muévelas a medida que avanzas.</p>
          </div>
        </div>
      </section>
    </WorkspaceLayout>
  );
}

function formatDueDate(value) {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" })
    .format(new Date(year, month - 1, day));
}

function isTaskOverdue(task, columnName) {
  if (!task.dueDate || columnName === "Hecho") return false;
  const today = new Date();
  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
  return task.dueDate.slice(0, 10) < todayString;
}

function TaskCard({ task, columnName, onEdit, dragDisabled = false }) {
  const {
    attributes,
    isDragging,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: task.id, disabled: dragDisabled });
  const overdue = isTaskOverdue(task, columnName);
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <article
      ref={setNodeRef}
      className={`task-card ${overdue ? "task-overdue" : ""}`}
      style={style}
      role="button"
      tabIndex={0}
      onClick={() => onEdit(task)}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          onEdit(task);
        }
      }}
    >
      <span className="task-id">
        <button
          className="task-drag-handle"
          type="button"
          aria-label={`Mover ${task.title}`}
          {...attributes}
          {...listeners}
          onClick={(event) => event.stopPropagation()}
        >
          <Grip size={14} />
        </button>
        Tarea
      </span>
      <strong>{task.title}</strong>
      {task.description && <span className="task-description">{task.description}</span>}
      <span className="task-footer">
        <span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority}</span>
        {task.dueDate && (
          <span className={`task-date ${overdue ? "overdue-date" : ""}`}>
            <CalendarDays size={13} /> {overdue ? "Vencida" : formatDueDate(task.dueDate)}
          </span>
        )}
      </span>
    </article>
  );
}

function DroppableKanbanColumn({
  column,
  tasks,
  dragDisabled,
  onAddTask,
  onEditTask,
}) {
  const { isOver, setNodeRef } = useDroppable({ id: `column:${column.id}` });
  const columnColor = ["gray", "purple", "green"][column.position] ?? "gray";

  return (
    <section
      ref={setNodeRef}
      className={`kanban-column ${isOver ? "column-drop-active" : ""}`}
    >
      <header className="column-heading">
        <span className={`column-dot ${columnColor}`} />
        <strong>{column.name}</strong>
        <small>{tasks.length}</small>
        <button aria-label={`Añadir tarea a ${column.name}`} onClick={() => onAddTask(column)}>
          <Plus size={17} />
        </button>
        <button aria-label="Más opciones"><Ellipsis size={17} /></button>
      </header>
      <SortableContext items={tasks.map((task) => task.id)} strategy={verticalListSortingStrategy}>
        <div className="task-list">
          {tasks.length
            ? tasks.map((task) => (
                <TaskCard
                  task={task}
                  columnName={column.name}
                  key={task.id}
                  onEdit={onEditTask}
                  dragDisabled={dragDisabled}
                />
              ))
            : <div className="empty-column"><SlidersHorizontal size={22} /><strong>{dragDisabled ? "No se encontraron tareas" : "Aún no hay tareas"}</strong><span>{dragDisabled ? "Prueba con otro título." : "Añade una tarea para empezar."}</span></div>}
        </div>
      </SortableContext>
      <button className="add-task-link" onClick={() => onAddTask(column)}>
        <Plus size={15} /> Añadir tarea
      </button>
    </section>
  );
}

function TaskModal({
  task,
  columnId,
  columns,
  boardName,
  onClose,
  onSubmit,
  onDelete,
  saving,
  deleting,
  error,
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="task-modal" onMouseDown={(event) => event.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Cerrar"><X size={20} /></button>
        <p className="modal-breadcrumb">
          {boardName} <span>/</span> <b>{task ? task.title : "Nueva tarea"}</b>
        </p>
        <h2>{task ? "Editar tarea" : "Nueva tarea"}</h2>
        <form onSubmit={onSubmit}>
          <label>Título *<input name="title" maxLength={200} defaultValue={task?.title ?? ""} autoFocus required /></label>
          <label>Descripción<textarea name="description" rows={3} maxLength={2000} defaultValue={task?.description ?? ""} /></label>
          <div className="modal-fields">
            <label>
              Estado
              <select name="columnId" defaultValue={columnId}>
                {columns.map((column) => <option value={column.id} key={column.id}>{column.name}</option>)}
              </select>
            </label>
            <label>
              Prioridad
              <select name="priority" defaultValue={task?.priority ?? "Media"}>
                <option>Alta</option><option>Media</option><option>Baja</option>
              </select>
            </label>
          </div>
          <label>Fecha límite<input name="dueDate" type="date" defaultValue={task?.dueDate?.slice(0, 10) ?? ""} /></label>
          {error && <p className="prototype-notice" role="alert">{error}</p>}
          <div className="modal-actions">
            <small>* Campo obligatorio</small>
            <button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
            <button type="submit" className="primary-button" disabled={saving}>
              {saving ? "Guardando..." : task ? "Guardar cambios" : "Guardar"}
            </button>
          </div>
        </form>
        {task && (
          <div className="delete-task">
            <strong><Trash2 size={16} /> ¿Eliminar esta tarea?</strong>
            <p>Se eliminará «{task.title}». Esta acción no se puede deshacer.</p>
            {confirmDelete ? (
              <>
                <button onClick={() => setConfirmDelete(false)}>Conservar tarea</button>
                <button className="delete-action" disabled={deleting} onClick={() => onDelete(task)}>
                  {deleting ? "Eliminando..." : "Sí, eliminar tarea"}
                </button>
              </>
            ) : (
              <button className="delete-action" onClick={() => setConfirmDelete(true)}>Eliminar tarea</button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function BoardPage() {
  const { boardId } = useParams();
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [taskColumn, setTaskColumn] = useState(null);
  const [editingTask, setEditingTask] = useState(null);
  const [taskSaving, setTaskSaving] = useState(false);
  const [taskDeleting, setTaskDeleting] = useState(false);
  const [taskError, setTaskError] = useState("");
  const [boardError, setBoardError] = useState("");
  const [activeDragTask, setActiveDragTask] = useState(null);
  const [isSavingMove, setIsSavingMove] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    let active = true;
    setBoard(null);
    setLoading(true);
    setLoadError("");
    apiRequest(`/api/boards/${boardId}`)
      .then(({ board: loadedBoard, boards: projectBoards }) => {
        if (active) setBoard({ ...loadedBoard, boards: projectBoards });
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [boardId]);

  async function createTask(event) {
    event.preventDefault();
    if (!board || !taskColumn) return;
    setTaskError("");
    setTaskSaving(true);
    const form = new FormData(event.currentTarget);
    try {
      const result = await apiRequest(`/api/boards/${board.id}/tasks`, {
        method: "POST",
        body: {
          title: form.get("title"),
          description: form.get("description"),
          columnId: taskColumn.id,
          priority: form.get("priority"),
          dueDate: form.get("dueDate") || null,
        },
      });
      setBoard((current) => ({
        ...current,
        columns: current.columns.map((column) =>
          column.id === taskColumn.id
            ? { ...column, tasks: [...column.tasks, result.task] }
            : column,
        ),
      }));
      setTaskColumn(null);
    } catch (error) {
      setTaskError(error.message);
    } finally {
      setTaskSaving(false);
    }
  }

  async function saveTask(event) {
      event.preventDefault();
      if (!board || !editingTask) return;
      setTaskError("");
      setTaskSaving(true);
      const form = new FormData(event.currentTarget);
      try {
        const { task } = await apiRequest(`/api/tasks/${editingTask.id}`, {
          method: "PATCH",
          body: {
            title: form.get("title"),
            description: form.get("description"),
            priority: form.get("priority"),
            dueDate: form.get("dueDate") || null,
            columnId: form.get("columnId"),
          },
        });
        setBoard((current) => ({
          ...current,
          columns: current.columns.map((column) => {
            const withoutTask = column.tasks.filter((item) => item.id !== task.id);
            if (column.id === task.columnId) {
              withoutTask.splice(task.position, 0, task);
            }
            return {
              ...column,
              tasks: withoutTask.map((item, position) => ({ ...item, position })),
            };
          }),
        }));
        setEditingTask(null);
        setTaskColumn(null);
      } catch (error) {
        setTaskError(error.message);
      } finally {
        setTaskSaving(false);
      }
  }

  async function deleteTask(task) {
      const previousBoard = board;
      setTaskDeleting(true);
      setTaskError("");
      setBoard((current) => ({
        ...current,
        columns: current.columns.map((column) => ({
          ...column,
          tasks: column.tasks
            .filter((item) => item.id !== task.id)
            .map((item, position) => ({ ...item, position })),
        })),
      }));
      try {
        await apiRequest(`/api/tasks/${task.id}`, { method: "DELETE" });
        setEditingTask(null);
        setTaskColumn(null);
      } catch (error) {
        setBoard(previousBoard);
        setTaskError(error.message);
      } finally {
        setTaskDeleting(false);
      }
  }

  function reorderBoard(current, taskId, targetColumnId, targetPosition) {
      const sourceColumn = current.columns.find((column) =>
        column.tasks.some((task) => task.id === taskId),
      );
      const destinationColumn = current.columns.find((column) => column.id === targetColumnId);
      if (!sourceColumn || !destinationColumn) return current;

      const task = sourceColumn.tasks.find((item) => item.id === taskId);
      const sourceTasks = sourceColumn.tasks.filter((item) => item.id !== taskId);
      const destinationTasks = sourceColumn.id === destinationColumn.id
        ? sourceTasks
        : [...destinationColumn.tasks];
      const boundedPosition = Math.max(0, Math.min(targetPosition, destinationTasks.length));
      destinationTasks.splice(boundedPosition, 0, {
        ...task,
        columnId: targetColumnId,
      });

      return {
        ...current,
        columns: current.columns.map((column) => {
          if (column.id === sourceColumn.id && column.id === destinationColumn.id) {
            return {
              ...column,
              tasks: destinationTasks.map((item, position) => ({ ...item, position })),
            };
          }
          if (column.id === sourceColumn.id) {
            return { ...column, tasks: sourceTasks.map((item, position) => ({ ...item, position })) };
          }
          if (column.id === destinationColumn.id) {
            return {
              ...column,
              tasks: destinationTasks.map((item, position) => ({ ...item, position })),
            };
          }
          return column;
        }),
      };
  }

  async function handleDragEnd(event) {
      setActiveDragTask(null);
      const { active, over } = event;
      if (!over || !board) return;

      const taskId = String(active.id);
      const task = board.columns.flatMap((column) => column.tasks).find((item) => item.id === taskId);
      if (!task) return;

      const targetTask = board.columns.flatMap((column) => column.tasks)
        .find((item) => item.id === String(over.id));
      const targetColumnId = targetTask
        ? board.columns.find((column) => column.tasks.some((item) => item.id === targetTask.id))?.id
        : String(over.id).startsWith("column:")
          ? String(over.id).slice("column:".length)
          : null;
      if (!targetColumnId) return;

      const targetColumn = board.columns.find((column) => column.id === targetColumnId);
      const targetPosition = targetTask
        ? targetColumn.tasks.findIndex((item) => item.id === targetTask.id)
        : targetColumn.tasks.length;
      const sourceColumn = board.columns.find((column) => column.tasks.some((item) => item.id === taskId));
      if (!sourceColumn || (sourceColumn.id === targetColumnId && sourceColumn.tasks.findIndex((item) => item.id === taskId) === targetPosition)) {
        return;
      }

      const previousBoard = board;
      const optimisticBoard = reorderBoard(board, taskId, targetColumnId, targetPosition);
      setBoard(optimisticBoard);
      setBoardError("");
      setIsSavingMove(true);
      try {
        const { task: savedTask } = await apiRequest(`/api/tasks/${taskId}/move`, {
          method: "PATCH",
          body: { columnId: targetColumnId, position: targetPosition },
        });
        setBoard((current) => ({
          ...current,
          columns: current.columns.map((column) => ({
            ...column,
            tasks: column.tasks.map((item) => item.id === savedTask.id ? savedTask : item),
          })),
        }));
      } catch (error) {
        setBoard(previousBoard);
        setBoardError(error.message || "No se pudo mover la tarea. Inténtalo otra vez.");
    } finally {
      setIsSavingMove(false);
    }
  }

  if (loading) {
    return <main className="route-loading" aria-live="polite">Cargando tablero...</main>;
  }
  if (loadError || !board) {
    return (
      <WorkspaceLayout>
        <section className="page-content"><p className="prototype-notice" role="alert">{loadError || "Tablero no encontrado"}</p></section>
      </WorkspaceLayout>
    );
  }

  const projectBoards = board.boards;
  const totalTasks = board.columns.reduce((total, column) => total + column.tasks.length, 0);
  const completedTasks = board.columns
    .filter((column) => column.name === "Hecho")
    .reduce((total, column) => total + column.tasks.length, 0);
  const hasFilters = Boolean(search.trim()) || priorityFilter !== "all" || statusFilter !== "all";
  const { columns: filteredColumns, taskCount: filteredTaskCount } = filterBoardColumns(board.columns, {
    search,
    priority: priorityFilter,
    status: statusFilter,
  });

  return (
    <WorkspaceLayout activeBoard={board} projectBoards={projectBoards}>
      <section className="page-content kanban-page">
        <div className="kanban-heading">
          <div>
            <div className="board-title-line"><h1>{board.name}</h1><span className="personal-pill">Personal</span></div>
            {board.description && <p className="muted">{board.description}</p>}
            <p className="board-stats">{totalTasks} tareas <span><CheckCircle2 size={13} /> {completedTasks} completadas</span></p>
          </div>
          <div className="heading-actions">
            <Link className="secondary-button" to={`/boards/${board.id}/settings`}><Settings2 size={16} /> Gestionar tablero</Link>
            <button
              className="primary-button"
              onClick={() => {
                setTaskColumn(board.columns.find((column) => column.position === 0) ?? board.columns[0]);
                setTaskError("");
              }}
            >
              <Plus size={18} /> Nueva tarea
            </button>
          </div>
        </div>
        {boardError && <p className="prototype-notice" role="alert">{boardError}</p>}
        <div className="filters-row">
          <label className="search-field">
            <Search size={18} />
            <input
              aria-label="Buscar tareas por título"
              placeholder="Buscar tareas por título..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && <button type="button" aria-label="Limpiar búsqueda" onClick={() => setSearch("")}><X size={15} /></button>}
          </label>
          <label className="filter-select">
            <select aria-label="Filtrar por prioridad" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}>
              <option value="all">Prioridad</option>
              <option value="Alta">Alta</option>
              <option value="Media">Media</option>
              <option value="Baja">Baja</option>
            </select>
            <ChevronDown size={16} />
          </label>
          <label className="filter-select">
            <select aria-label="Filtrar por estado" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">Estado</option>
              {board.columns.map((column) => <option value={column.id} key={column.id}>{column.name}</option>)}
            </select>
            <ChevronDown size={16} />
          </label>
          {hasFilters && (
            <button
              className="clear-filters"
              type="button"
              onClick={() => {
                setSearch("");
                setPriorityFilter("all");
                setStatusFilter("all");
              }}
            >
              Limpiar filtros
            </button>
          )}
          <span className="result-count">
            {hasFilters ? `${filteredTaskCount} de ${totalTasks} tareas` : `${totalTasks} tareas`}
          </span>
          <span className="view-pill"><LayoutGrid size={15} /> Kanban</span>
        </div>
        {hasFilters && filteredTaskCount === 0 && (
          <p className="no-results-message" role="status">No se encontraron tareas</p>
        )}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={({ active }) => {
            setActiveDragTask(board.columns.flatMap((column) => column.tasks).find((task) => task.id === active.id) ?? null);
          }}
          onDragCancel={() => setActiveDragTask(null)}
          onDragEnd={handleDragEnd}
        >
          <div className="kanban-columns">
          {filteredColumns.map((column) => {
            const tasks = column.visibleTasks;
            return (
              <DroppableKanbanColumn
                key={column.id}
                column={column}
                tasks={tasks}
                dragDisabled={hasFilters || isSavingMove}
                onAddTask={(targetColumn) => {
                  setEditingTask(null);
                  setTaskColumn(targetColumn);
                  setTaskError("");
                }}
                onEditTask={(task) => {
                  setEditingTask(task);
                  setTaskColumn(board.columns.find((item) => item.tasks.some((candidate) => candidate.id === task.id)));
                  setTaskError("");
                }}
              />
            );
          })}
          </div>
          <DragOverlay>
            {activeDragTask ? (
              <div className="task-card task-card-overlay">
                <strong>{activeDragTask.title}</strong>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
        <div className="kanban-hint"><Grip size={14} /> Arrastra una tarjeta a otra columna para cambiar su estado.</div>
      </section>
      {(taskColumn || editingTask) && (
        <TaskModal
          task={editingTask}
          columnId={taskColumn?.id}
          columns={board.columns}
          boardName={board.name}
          onClose={() => {
            setTaskColumn(null);
            setEditingTask(null);
          }}
          onSubmit={editingTask ? saveTask : createTask}
          onDelete={deleteTask}
          saving={taskSaving}
          deleting={taskDeleting}
          error={taskError}
        />
      )}
    </WorkspaceLayout>
  );
}

function BoardSettingsPage() {
  const { boardId } = useParams();
  const [notice, setNotice] = useState("");
  const [board, setBoard] = useState(null);
  const [boardList, setBoardList] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [confirmBoardName, setConfirmBoardName] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    apiRequest(`/api/boards/${boardId}`)
      .then(({ board: loadedBoard, boards: projectBoards }) => {
        if (active) {
          setBoard(loadedBoard);
          setBoardList(projectBoards);
        }
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      });
    return () => {
      active = false;
    };
  }, [boardId]);

  if (loadError) {
    return (
      <WorkspaceLayout>
        <section className="page-content"><p className="prototype-notice" role="alert">{loadError}</p></section>
      </WorkspaceLayout>
    );
  }
  if (!board) {
    return <main className="route-loading" aria-live="polite">Cargando tablero...</main>;
  }

  const taskCount = board.columns.reduce((total, column) => total + column.tasks.length, 0);

  async function saveBoard(event) {
    event.preventDefault();
    setNotice("");
    setSaving(true);
    const form = new FormData(event.currentTarget);
    try {
      const { board: updatedBoard } = await apiRequest(`/api/boards/${board.id}`, {
        method: "PATCH",
        body: {
          name: form.get("name"),
          description: form.get("description"),
        },
      });
      setBoard((current) => ({ ...current, ...updatedBoard }));
      setBoardList((current) => current.map((item) =>
        item.id === updatedBoard.id ? { ...item, ...updatedBoard } : item,
      ));
      setConfirmBoardName("");
      setNotice("Cambios guardados.");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteBoard() {
    if (confirmBoardName !== board.name) return;
    setDeleting(true);
    setNotice("");
    try {
      await apiRequest(`/api/boards/${board.id}`, { method: "DELETE" });
      navigate("/boards", { replace: true });
    } catch (error) {
      setNotice(error.message);
      setDeleting(false);
    }
  }

  return (
    <WorkspaceLayout activeBoard={board} projectBoards={boardList}>
      <section className="page-content settings-page">
        <Link className="back-link" to={`/boards/${board.id}`}><ArrowLeft size={15} /> Volver a {board.name}</Link>
        <div className="settings-title">
          <div><h1>Un tablero a tu manera</h1><p className="muted">Edita los detalles y adapta las columnas a tu forma de trabajar.</p></div>
          <div>
            <button className="secondary-button" onClick={() => navigate(`/boards/${board.id}`)}>Cancelar</button>
            <button className="primary-button" type="submit" form="board-settings-form" disabled={saving}>
              {saving ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </div>
        <div className="settings-grid">
          <div className="settings-left">
            <section className="settings-card">
              <h2><SlidersHorizontal size={18} /> Detalles del tablero</h2>
              <form id="board-settings-form" onSubmit={saveBoard}>
                <label>Nombre del tablero *<input name="name" defaultValue={board.name} maxLength={100} required /></label>
                <label>Descripción<textarea name="description" defaultValue={board.description ?? ""} rows={3} maxLength={1000} /></label>
                <strong>Color del tablero</strong>
                <div className="color-options"><i className="color-purple"><Check size={17} /></i><i className="color-green" /><i className="color-ochre" /><i className="color-rose" /><i className="color-blue" /></div>
              </form>
            </section>
            <section className="settings-card danger-card">
              <h2><Trash2 size={17} /> Eliminar tablero</h2>
              <p>Se eliminarán «{board.name}», sus {board.columns.length} columnas y sus {taskCount} tareas. Esta acción no se puede deshacer.</p>
              <label>Escribe el nombre del tablero para confirmar<input value={confirmBoardName} onChange={(event) => setConfirmBoardName(event.target.value)} placeholder={board.name} /></label>
              <button className="danger-button" disabled={confirmBoardName !== board.name || deleting} onClick={deleteBoard}>
                {deleting ? "Eliminando..." : "Sí, eliminar tablero"}
              </button>
            </section>
          </div>
          <section className="settings-card columns-settings">
            <h2><LayoutGrid size={18} /> Columnas <span>{board.columns.length} columnas</span></h2>
            <p>Renombra las columnas o arrástralas para cambiar su orden. Cada columna representa un estado.</p>
            {board.columns.map((column) => <div className="editable-column" key={column.id}><Grip size={14} /><input defaultValue={column.name} /><small>{column.tasks.length} tareas</small><Trash2 size={16} /></div>)}
            <strong>Nueva columna</strong>
            <div className="new-column-row"><input placeholder="Nombre de la columna" /><button className="secondary-button"><Plus size={16} /> Añadir</button></div>
            <div className="column-warning"><strong>¿Eliminar una columna?</strong><p>Elige dónde mover sus tareas antes de eliminarla. Tus tareas se conservarán.</p><label>Mover las tareas a<select defaultValue="Por hacer"><option>Por hacer</option><option>En progreso</option><option>Hecho</option></select></label><button className="danger-button">Mover y eliminar columna</button></div>
            {notice && <p className="prototype-notice">{notice}</p>}
          </section>
        </div>
      </section>
    </WorkspaceLayout>
  );
}

function ProtectedRoute({ children }) {
  const [status, setStatus] = useState("checking");

  useEffect(() => {
    let active = true;
    const token = getAuthToken();
    if (!token) {
      setStatus("unauthorized");
      return () => {
        active = false;
      };
    }

    apiRequest("/api/auth/me")
      .then(() => {
        if (active) setStatus("authorized");
      })
      .catch(() => {
        clearAuthToken();
        if (active) setStatus("unauthorized");
      });

    return () => {
      active = false;
    };
  }, []);

  if (status === "checking") {
    return <main className="route-loading" aria-live="polite">Cargando tu espacio...</main>;
  }
  return status === "authorized" ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/boards" element={<ProtectedRoute><BoardsPage /></ProtectedRoute>} />
      <Route path="/boards/:boardId" element={<ProtectedRoute><BoardPage /></ProtectedRoute>} />
      <Route path="/boards/:boardId/settings" element={<ProtectedRoute><BoardSettingsPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
