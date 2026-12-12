-- This signs every user out and forgets every known device. Make a backup first.
DROP TABLE known_devices;
DROP TABLE sessions;
