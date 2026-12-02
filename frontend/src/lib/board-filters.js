export function filterBoardColumns(columns, { search = "", priority = "all", status = "all" }) {
  const query = search.trim().toLocaleLowerCase();
  const filteredColumns = columns.map((column) => ({
    ...column,
    visibleTasks: column.tasks.filter((task) =>
      task.title.toLocaleLowerCase().includes(query) &&
      (priority === "all" || task.priority === priority) &&
      (status === "all" || column.id === status),
    ),
  }));
  const taskCount = filteredColumns.reduce((count, column) => count + column.visibleTasks.length, 0);

  return { columns: filteredColumns, taskCount };
}
