CREATE TABLE IF NOT EXISTS profiles (
 id TEXT PRIMARY KEY, player_tag TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL,
 avatar_url TEXT, session_hash TEXT UNIQUE NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS characters (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 name TEXT NOT NULL, model_type TEXT NOT NULL, primary_color TEXT NOT NULL, badge_image_url TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(owner_id,name)
);
CREATE TABLE IF NOT EXISTS boards (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 name TEXT NOT NULL, theme TEXT NOT NULL DEFAULT 'campus', start_bonus INTEGER DEFAULT 2000,
 tiles_json TEXT NOT NULL CHECK(json_valid(tiles_json) AND json_array_length(tiles_json)=32),
 is_public INTEGER NOT NULL DEFAULT 1 CHECK(is_public IN (0,1)),
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(owner_id,name)
);
CREATE TABLE IF NOT EXISTS event_decks (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 name TEXT NOT NULL, is_public INTEGER NOT NULL DEFAULT 1 CHECK(is_public IN (0,1)),
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(owner_id,name)
);
CREATE TABLE IF NOT EXISTS event_cards (
 id TEXT PRIMARY KEY, deck_id TEXT NOT NULL REFERENCES event_decks(id) ON DELETE CASCADE,
 steps INTEGER NOT NULL CHECK ((steps BETWEEN 2 AND 12) OR (steps BETWEEN -6 AND -1)),
 title TEXT NOT NULL, description TEXT NOT NULL, image_url TEXT, money_delta INTEGER DEFAULT 0,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE INDEX IF NOT EXISTS cards_by_deck ON event_cards(deck_id);
CREATE TABLE IF NOT EXISTS rooms (
 id TEXT PRIMARY KEY, room_code TEXT UNIQUE NOT NULL, room_name TEXT NOT NULL,
 host_id TEXT NOT NULL REFERENCES profiles(id), board_id TEXT REFERENCES boards(id) ON DELETE SET NULL,
 deck_id TEXT REFERENCES event_decks(id) ON DELETE SET NULL, status TEXT DEFAULT 'waiting',
 max_players INTEGER DEFAULT 4 CHECK(max_players BETWEEN 2 AND 4),
 turn_limit INTEGER DEFAULT 20 CHECK(turn_limit IN (0,15,20)),
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS assets (
 id TEXT PRIMARY KEY, content_type TEXT NOT NULL, data BLOB NOT NULL,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
