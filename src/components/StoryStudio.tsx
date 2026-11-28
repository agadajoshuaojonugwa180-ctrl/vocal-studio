import React, { useState } from 'react';
import {
  Users2,
  Plus,
  Play,
  Trash2,
  Sparkles,
  Download,
  Mic2,
  CheckCircle2,
  RotateCcw
} from 'lucide-react';
import { VoiceDefinition, User, GenerationJob } from '../types/index.js';
import { api } from '../lib/api.js';

interface Character {
  id: string;
  name: string;
  voiceId: string;
  color: string;
}

interface DialogueBlock {
  id: string;
  characterId: string;
  text: string;
  audioUrl?: string;
  duration?: number;
}

interface StoryStudioProps {
  voices: VoiceDefinition[];
  currentUser: User | null;
  onJobComplete: (job: GenerationJob) => void;
  onRefreshUser: () => void;
}

const DEFAULT_CHARACTERS: Character[] = [
  { id: 'char_narrator', name: 'Narrator', voiceId: 'gb_charlotte', color: 'bg-emerald-500' },
  { id: 'char_chidi', name: 'Chidi (Tech Founder)', voiceId: 'ng_chidi', color: 'bg-teal-500' },
  { id: 'char_amina', name: 'Amina (Architect)', voiceId: 'ng_amina', color: 'bg-amber-500' }
];

const DEFAULT_DIALOGUE: DialogueBlock[] = [
  {
    id: 'block_1',
    characterId: 'char_narrator',
    text: 'Under the glittering night sky of Victoria Island, two visionaries met at the edge of the Marina.'
  },
  {
    id: 'block_2',
    characterId: 'char_chidi',
    text: 'Amina, the neural speech engine passed all benchmarks today. Over two thousand words without a single glitch!'
  },
  {
    id: 'block_3',
    characterId: 'char_amina',
    text: 'I knew it would. When you engineer acoustic integrity into the architecture, the voices speak for themselves.'
  },
  {
    id: 'block_4',
    characterId: 'char_narrator',
    text: 'Together, they stepped forward into a new era of global African storytelling.'
  }
];

export const StoryStudio: React.FC<StoryStudioProps> = ({
  voices,
  currentUser,
  onJobComplete,
  onRefreshUser
}) => {
  const [characters, setCharacters] = useState<Character[]>(DEFAULT_CHARACTERS);
  const [dialogue, setDialogue] = useState<DialogueBlock[]>(DEFAULT_DIALOGUE);
  const [newCharName, setNewCharName] = useState('');
  const [newCharVoiceId, setNewCharVoiceId] = useState('us_marcus');
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  const handleAddCharacter = () => {
    if (!newCharName.trim()) return;
    const colors = ['bg-blue-500', 'bg-purple-500', 'bg-rose-500', 'bg-orange-500'];
    const newChar: Character = {
      id: `char_${Date.now()}`,
      name: newCharName.trim(),
      voiceId: newCharVoiceId,
      color: colors[characters.length % colors.length]
    };
    setCharacters([...characters, newChar]);
    setNewCharName('');
  };

  const handleAddBlock = () => {
    const newBlock: DialogueBlock = {
      id: `block_${Date.now()}`,
      characterId: characters[0].id,
      text: ''
    };
    setDialogue([...dialogue, newBlock]);
  };

  const handleRemoveBlock = (id: string) => {
    setDialogue(dialogue.filter((b) => b.id !== id));
  };

  const handleUpdateBlock = (id: string, updates: Partial<DialogueBlock>) => {
    setDialogue(dialogue.map((b) => (b.id === id ? { ...b, ...updates } : b)));
  };

  const handleGenerateStory = async () => {
    // Generate combined script formatted with character cues
    const combinedScript = dialogue
      .map((d) => {
        const char = characters.find((c) => c.id === d.characterId);
        return `${char?.name || 'Voice'}: ${d.text}`;
      })
      .join('\n\n');

    setIsGenerating(true);
    setStatusText('Synthesizing multi-character story scene...');

    try {
      // Generate using the primary narrator voice
      const res = await api.createJob({
        title: 'Multi-Character Story Production',
        script: combinedScript,
        voiceId: characters[0]?.voiceId || 'ng_amina',
        speed: 1.0,
        pitch: 1.0
      });

      // Poll until ready
      const checkPoll = setInterval(async () => {
        const j = await api.getJob(res.job.id);
        if (j.job.status === 'completed') {
          clearInterval(checkPoll);
          setIsGenerating(false);
          setStatusText('Scene audio production completed!');
          onJobComplete(j.job);
          onRefreshUser();
        } else if (j.job.status === 'failed') {
          clearInterval(checkPoll);
          setIsGenerating(false);
          setStatusText(`Generation failed: ${j.job.error}`);
        }
      }, 1000);
    } catch (e: any) {
      setIsGenerating(false);
      setStatusText(e.message || 'Failed to synthesize story');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Users2 className="w-6 h-6 text-emerald-400" />
            <span>Multi-Voice Story Studio</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Build interactive dramatic dialogues, audiobooks, and radio podcasts with distinct character casts.
          </p>
        </div>

        <button
          onClick={handleGenerateStory}
          disabled={isGenerating || dialogue.length === 0}
          className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-95 transition-all self-start md:self-auto"
        >
          {isGenerating ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
          <span>{isGenerating ? 'Synthesizing Scene...' : 'Produce Full Story'}</span>
        </button>
      </div>

      {statusText && (
        <div className="p-3 bg-slate-900 border border-emerald-500/40 rounded-xl text-xs text-emerald-300 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusText}</span>
        </div>
      )}

      {/* Cast of Characters Banner */}
      <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Scene Cast & Character Voices ({characters.length})
        </h3>

        <div className="flex flex-wrap items-center gap-2.5">
          {characters.map((char) => {
            const voice = voices.find((v) => v.id === char.voiceId);
            return (
              <div
                key={char.id}
                className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-2 text-xs"
              >
                <div className={`w-3 h-3 rounded-full ${char.color}`} />
                <span className="font-bold text-white">{char.name}</span>
                <span className="text-[11px] text-slate-400">({voice?.name || char.voiceId})</span>
              </div>
            );
          })}

          {/* Add Character Quick Inline */}
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
            <input
              type="text"
              placeholder="New character..."
              value={newCharName}
              onChange={(e) => setNewCharName(e.target.value)}
              className="px-2 py-1 bg-transparent text-white text-xs outline-none w-28"
            />
            <select
              value={newCharVoiceId}
              onChange={(e) => setNewCharVoiceId(e.target.value)}
              className="px-2 py-1 bg-slate-900 text-slate-300 text-xs rounded border border-slate-700 outline-none"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.accent})
                </option>
              ))}
            </select>
            <button
              onClick={handleAddCharacter}
              className="p-1 rounded bg-emerald-500 text-slate-950 hover:bg-emerald-400 font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Dialogue Blocks List */}
      <div className="space-y-3">
        {dialogue.map((block, idx) => {
          const char = characters.find((c) => c.id === block.characterId) || characters[0];
          return (
            <div
              key={block.id}
              className="bg-slate-900 rounded-2xl border border-slate-800 p-4 space-y-2 shadow-lg"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-500">#{idx + 1}</span>
                  <select
                    value={block.characterId}
                    onChange={(e) => handleUpdateBlock(block.id, { characterId: e.target.value })}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-white outline-none"
                  >
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={() => handleRemoveBlock(block.id)}
                  className="p-1 text-slate-500 hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <textarea
                value={block.text}
                onChange={(e) => handleUpdateBlock(block.id, { text: e.target.value })}
                placeholder="Enter character dialogue..."
                rows={2}
                className="w-full p-3 bg-slate-950 rounded-xl border border-slate-800 text-slate-100 text-xs sm:text-sm outline-none resize-none"
              />
            </div>
          );
        })}

        <button
          onClick={handleAddBlock}
          className="w-full py-3 rounded-2xl border-2 border-dashed border-slate-800 hover:border-emerald-500/50 text-slate-400 hover:text-emerald-400 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Add Dialogue Line</span>
        </button>
      </div>
    </div>
  );
};
