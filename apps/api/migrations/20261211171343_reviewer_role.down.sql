-- This removes the role from every account that has it. Make a backup first.
DELETE FROM user_roles WHERE role = 'reviewer';
DELETE FROM roles WHERE name = 'reviewer';
