import React, { useState } from 'react';
import {
  FolderKanban,
  Plus,
  Trash2,
  ExternalLink,
  Clock,
  Mic2,
  Sparkles
} from 'lucide-react';
import { Project, VoiceDefinition } from '../types/index.js';
import { api } from '../lib/api.js';

interface MyProjectsProps {
  projects: Project[];
  voices: VoiceDefinition[];
  onRefreshProjects: () => void;
  onOpenProjectInStudio: (project: Project) => void;
  onNavigateToStudio: () => void;
}

export const MyProjects: React.FC<MyProjectsProps> = ({
  projects,
  voices,
  onRefreshProjects,
  onOpenProjectInStudio,
  onNavigateToStudio
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    try {
      await api.createProject({
        title: newTitle.trim(),
        script: '',
        voiceId: 'ng_amina',
        speed: 1.0,
        pitch: 1.0
      });
      setNewTitle('');
      setIsCreating(false);
      onRefreshProjects();
    } catch (e) {
      console.error('Failed to create project:', e);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this project?')) return;
    try {
      await api.deleteProject(id);
      onRefreshProjects();
    } catch (e) {
      console.error('Failed to delete project:', e);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <FolderKanban className="w-6 h-6 text-emerald-400" />
            <span>My Projects</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Organize, draft, and manage script voiceover productions.
          </p>
        </div>

        <button
          onClick={() => setIsCreating(true)}
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-95 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Project</span>
        </button>
      </div>

      {isCreating && (
        <div className="p-4 bg-slate-900 border border-emerald-500/50 rounded-2xl flex items-center gap-3">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Enter project title..."
            className="flex-1 px-3 py-2 bg-slate-950 rounded-xl border border-slate-800 text-sm text-white outline-none"
            autoFocus
          />
          <button
            onClick={handleCreate}
            className="px-4 py-2 bg-emerald-500 text-slate-950 font-bold text-xs rounded-xl"
          >
            Create
          </button>
          <button
            onClick={() => setIsCreating(false)}
            className="px-3 py-2 text-slate-400 hover:text-white text-xs"
          >
            Cancel
          </button>
        </div>
      )}

      {projects.length === 0 ? (
        <div className="py-16 text-center bg-slate-900/40 rounded-2xl border border-slate-800 space-y-3">
          <FolderKanban className="w-10 h-10 text-slate-700 mx-auto" />
          <h4 className="text-base font-bold text-slate-300">No projects yet</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Create a project or save scripts from the TTS Studio to keep track of your voiceover productions.
          </p>
          <button
            onClick={onNavigateToStudio}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-bold rounded-xl border border-slate-700"
          >
            Go to Studio
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((proj) => {
            const voice = voices.find((v) => v.id === proj.voiceId);
            const words = proj.script ? proj.script.split(/\s+/).filter(Boolean).length : 0;

            return (
              <div
                key={proj.id}
                className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-slate-700 flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <h4 className="text-base font-bold text-white truncate">{proj.title}</h4>
                    <button
                      onClick={() => handleDelete(proj.id)}
                      className="p-1 text-slate-500 hover:text-red-400 transition-colors"
                      title="Delete project"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-400 mt-2 line-clamp-3 leading-relaxed">
                    {proj.script || 'No script text entered yet.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <Mic2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{voice?.name || proj.voiceId}</span>
                    <span>•</span>
                    <span>{words}w</span>
                  </div>

                  <button
                    onClick={() => {
                      onOpenProjectInStudio(proj);
                      onNavigateToStudio();
                    }}
                    className="flex items-center gap-1 text-emerald-400 hover:underline font-bold"
                  >
                    <span>Open in Studio</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
