CREATE TABLE kanba.boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES kanba.users(id) ON DELETE CASCADE,
  name varchar(100) NOT NULL,
  description varchar(1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT boards_name_not_empty CHECK (length(trim(name)) > 0)
);

CREATE INDEX boards_user_id_idx ON kanba.boards (user_id);

CREATE TABLE kanba.columns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES kanba.boards(id) ON DELETE CASCADE,
  name varchar(50) NOT NULL,
  position integer NOT NULL CHECK (position >= 0),
  CONSTRAINT columns_name_not_empty CHECK (length(trim(name)) > 0),
  CONSTRAINT columns_board_position_unique UNIQUE (board_id, position)
);

CREATE INDEX columns_board_id_idx ON kanba.columns (board_id);

CREATE TABLE kanba.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  column_id uuid NOT NULL REFERENCES kanba.columns(id) ON DELETE CASCADE,
  title varchar(200) NOT NULL,
  description varchar(2000),
  priority varchar(10) NOT NULL DEFAULT 'Media'
    CHECK (priority IN ('Alta', 'Media', 'Baja')),
  due_date date,
  position integer NOT NULL CHECK (position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tasks_title_not_empty CHECK (length(trim(title)) > 0)
);

CREATE INDEX tasks_column_id_idx ON kanba.tasks (column_id);

ALTER TABLE kanba.boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE kanba.columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE kanba.tasks ENABLE ROW LEVEL SECURITY;
