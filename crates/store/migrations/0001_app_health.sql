CREATE TABLE app_health (
  id INTEGER PRIMARY KEY CHECK (id = 1)
) STRICT;

INSERT INTO app_health (id) VALUES (1);
