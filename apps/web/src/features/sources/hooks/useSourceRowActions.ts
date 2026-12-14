import { useState } from 'react';
import { toast } from 'sonner';
import { trpc } from '@/lib/trpc';

/** Shared inline URL editing, copy, and delete mutations for source rows and cards. */
export function useSourceRowActions(source: { id: number; url: string }) {
  const [isEditing, setIsEditing] = useState(false);
  const [editUrl, setEditUrl] = useState(source.url);
  const utils = trpc.useUtils();

  const updateMutation = trpc.manhwa.updateSourceUrl.useMutation({
    onSuccess: () => {
      toast.success('Source updated successfully!');
      setIsEditing(false);
      utils.manhwa.getAllSources.invalidate();
      utils.manhwa.getAll.invalidate();
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const removeMutation = trpc.manhwa.removeSource.useMutation({
    onSuccess: () => {
      toast.success('Source removed');
      utils.manhwa.getAllSources.invalidate();
      utils.manhwa.getAll.invalidate();
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const handleSave = () => {
    const trimmed = editUrl.trim();
    if (trimmed === source.url) {
      setIsEditing(false);
      return;
    }
    updateMutation.mutate({ id: source.id, url: trimmed });
  };

  const handleCancel = () => {
    setEditUrl(source.url);
    setIsEditing(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(source.url);
    toast.success('URL copied to clipboard');
  };

  return {
    isEditing,
    setIsEditing,
    editUrl,
    setEditUrl,
    updateMutation,
    removeMutation,
    handleSave,
    handleCancel,
    handleCopy,
  };
}
