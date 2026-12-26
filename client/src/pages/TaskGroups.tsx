import { useState } from 'react';
import { Play, Square, Plus, Trash2 } from 'lucide-react';
import { useAppContext, TaskGroupRow, MonitorInputRow } from '../context/AppContext';

export default function TaskGroups() {
  const {
    taskGroups,
    monitorInputs,
    tasks,
    addTaskGroup,
    addMonitorInput,
    deleteMonitorInput,
    startTaskGroup,
    stopTaskGroup,
  } = useAppContext();

  const [name, setName] = useState('');
  const [siteModuleId, setSiteModuleId] = useState('shopify');
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [inputPayload, setInputPayload] = useState('');
  const [runningId, setRunningId] = useState<string | null>(null);

  const inputsFor = (groupId: string) => monitorInputs.filter((m) => m.taskGroupId === groupId);
  const tasksFor = (groupId: string) => tasks.filter((t) => t.taskGroupId === groupId);

  const handleCreateGroup = async () => {
    if (!name.trim()) return;
    await addTaskGroup({ name: name.trim(), siteModuleId, monitorIntervalMs: 3000, autoCheckout: false });
    setName('');
  };

  const handleAddInput = async () => {
    const gid = selectedGroup ?? taskGroups[0]?.id;
    if (!gid || !inputPayload.trim()) return;
    await addMonitorInput({ taskGroupId: gid, inputType: 'url', payload: inputPayload.trim() });
    setInputPayload('');
  };

  const runGroup = async (id: string) => {
    setRunningId(id);
    try {
      await startTaskGroup(id);
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-xl font-bold text-foreground">Task groups</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Shared monitor loop per site. Link tasks to a group, add product URLs, then start the group from the desktop app.
        </p>
      </div>

      <div className="card p-4 grid md:grid-cols-2 gap-4 max-w-3xl">
        <div className="space-y-2">
          <h2 className="text-sm font-semibold">New group</h2>
          <input className="form-input" placeholder="Group name" value={name} onChange={(e) => setName(e.target.value)} />
          <select className="form-input" value={siteModuleId} onChange={(e) => setSiteModuleId(e.target.value)}>
            <option value="shopify">Shopify</option>
            <option value="mock">Mock</option>
            <option value="nike-snkrs">Nike SNKRS</option>
          </select>
          <button type="button" className="btn-primary text-xs gap-1.5 inline-flex items-center" onClick={handleCreateGroup}>
            <Plus className="w-3.5 h-3.5" /> Create
          </button>
        </div>
        <div className="space-y-2">
          <h2 className="text-sm font-semibold">Monitor input (URL)</h2>
          <select className="form-input" value={selectedGroup ?? taskGroups[0]?.id ?? ''} onChange={(e) => setSelectedGroup(e.target.value)}>
            {taskGroups.map((g: TaskGroupRow) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
          <input className="form-input" placeholder="https://store.com/products/handle" value={inputPayload} onChange={(e) => setInputPayload(e.target.value)} />
          <button type="button" className="btn-secondary text-xs" onClick={handleAddInput}>Add monitor URL</button>
        </div>
      </div>

      <div className="space-y-4">
        {taskGroups.map((g: TaskGroupRow) => (
          <div key={g.id} className="card p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2 justify-between">
              <div>
                <p className="font-semibold text-foreground">{g.name}</p>
                <p className="text-xs text-muted-foreground">
                  {g.siteModuleId} · poll {g.monitorIntervalMs}ms · {tasksFor(g.id).length} task(s)
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-primary text-xs gap-1 inline-flex items-center"
                  disabled={runningId === g.id}
                  onClick={() => runGroup(g.id)}
                >
                  <Play className="w-3.5 h-3.5" /> Start monitor
                </button>
                <button type="button" className="btn-secondary text-xs gap-1 inline-flex items-center" onClick={() => stopTaskGroup(g.id)}>
                  <Square className="w-3.5 h-3.5" /> Stop
                </button>
              </div>
            </div>
            <ul className="text-sm space-y-1">
              {inputsFor(g.id).map((m: MonitorInputRow) => (
                <li key={m.id} className="flex items-center justify-between gap-2 rounded bg-secondary/40 px-2 py-1">
                  <span className="truncate font-mono text-xs">{m.payload}</span>
                  <button type="button" className="text-red-400" onClick={() => deleteMonitorInput(m.id)} aria-label="Remove">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
              {!inputsFor(g.id).length && (
                <li className="text-muted-foreground text-xs">No monitor URLs yet.</li>
              )}
            </ul>
          </div>
        ))}
        {!taskGroups.length && <p className="text-muted-foreground text-sm">Create a task group to begin monitoring.</p>}
      </div>
    </div>
  );
}