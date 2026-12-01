-- Bulk imports may reference a reply whose parent appears in a later batch.
ALTER TABLE messages ALTER CONSTRAINT messages_parent_message_id_fkey DEFERRABLE INITIALLY IMMEDIATE;
