-- Persistent marks: D1KV rewrites kv rows with INSERT OR REPLACE.
CREATE TABLE IF NOT EXISTS demo_data (
  key TEXT PRIMARY KEY,
  is_demo INTEGER NOT NULL DEFAULT 1 CHECK (is_demo IN (0, 1))
);

INSERT OR IGNORE INTO demo_data (key, is_demo) VALUES
  ('profile:demo_artista_ipfs', 1),
  ('profile:demo_coleccion_ipfs', 1),
  ('profile:demo_titular_ipfs', 1),
  ('address:GDRPMOE6HBRTA7SIPHWMNCZ5LCELFJ4D5BC3QQ67IXOJ36MBF4TMLG3M', 1),
  ('address:GBARSHOMTCXKGL4OVXOKLQMR6A2HMS7ZL5L2VGUUTBZ4GZY6QDHMGACA', 1),
  ('address:GCPVAZKFEFDPVUDTGBIUZ32VQVX7FRTRVOPQ2CUE5O4EINJTHU4B6E6Z', 1),
  ('offer:demo_artista_ipfs:demo', 1),
  ('certificate:100006', 1),
  ('certificate:100007', 1),
  ('commission:100010', 1),
  ('commission:100011', 1),
  ('commission:100012', 1),
  ('commission:100013', 1),
  ('commission:100014', 1),
  ('commission:100015', 1),
  ('commission:100016', 1),
  ('commission:100017', 1),
  ('commission:100018', 1),
  ('commission:100019', 1),
  ('commission:100020', 1),
  ('commission:100021', 1),
  ('commission:32', 1),
  ('address:GCWQLWKT4KH75FOCPLZVONHJSSJXEL6BY7R3E35GXZZNZLEYSJJVGQBT', 1),
  ('address:GCQSWYROG5SINYBHT6PYSYGUGSIEOJ5K47HKLNELOO3TVOYRASAUVHPG', 1),
  ('address:GBZ3HVJGFUL4ADKXKFY746EP76Q4SB7446TNBZ2RGC6OULQ4NVZ6CAUJ', 1),
  ('address:GBLNBS5PGWJGLSD4OAA5TIVW5OULNGK5ZTH7OFAVG5MICSWUOZN2AEYW', 1),
  ('address:GAGIA53FI3R2P73PW7JPLTVMSWHHP66UNCEOFC7G5NP4QIYA7ZIZMOYO', 1),
  ('address:GCVLDO5FNIMBJN5XFCO6WA6OWY6TI232UHM7SRVYLYDHIHOVOHBP7ABQ', 1),
  ('address:GBMGHGKZGCKJA27DQKAX2UUGZKSCAAPIIM4E55GVVGXCONXSDFALO5M7', 1),
  ('address:GCB54R2KDY2IDHGYS2ZYFKW32ARAKDUYMGHMRR2OUIVEZLSZWBLJLMGY', 1),
  ('review:kathonejo:ex:1', 1),
  ('review:kathonejo:ex:2', 1),
  ('review:kathonejo:ex:3', 1),
  ('review:kathonejo:ex:4', 1);

-- Other test accounts that never published a profile.
INSERT OR IGNORE INTO demo_data (key, is_demo)
SELECT 'address:' || substr(key, 7), 1 FROM kv
WHERE key >= 'label:' AND key < 'label;'
AND (lower(value) LIKE '%prueba%' OR lower(value) IN ('nameshm1a','pkmmyalwwfd','nombres81dj','nombresz1pk','namesl89a','pkcmyalz9h8','pkmmyalw','pkmmyalpmdj','names0mye','nombres1dex','pkmmyalrfz0'));
