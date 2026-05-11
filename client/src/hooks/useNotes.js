import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

export function useNotes(params = {}) {
  const [notes, setNotes] = useState([]);
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const paramsKey = JSON.stringify(params || {});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [noteRows, folderRows] = await Promise.all([api.notes.list(params), api.notes.folders()]);
      setNotes(noteRows);
      setFolders(folderRows);
      return { notes: noteRows, folders: folderRows };
    } catch (requestError) {
      setError(requestError.message);
      throw requestError;
    } finally {
      setLoading(false);
    }
  }, [paramsKey]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return {
    notes,
    folders,
    loading,
    error,
    reload: load,
    createNote: api.notes.create,
    updateNote: api.notes.update,
    deleteNote: api.notes.remove,
    createFolder: api.notes.createFolder,
    deleteFolder: api.notes.deleteFolder,
    addTag: api.notes.addTag,
    removeTag: api.notes.removeTag
  };
}
