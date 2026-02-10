import React, { useEffect, useMemo, useRef, useState } from "react";
import "./index.css";

const NOTES_KEY = "cfw_notes";
const SCHEDULE_KEY = "cfw_schedule";

function toLocalInputValue(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function formatDisplay(value) {
  if (!value) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function loadNotes() {
  try {
    return localStorage.getItem(NOTES_KEY) || "";
  } catch (error) {
    return "";
  }
}

function saveNotes(value) {
  try {
    localStorage.setItem(NOTES_KEY, value);
  } catch (error) {
   
  }
}

function loadSchedule() {
  try {
    const raw = localStorage.getItem(SCHEDULE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch (error) {
    return [];
  }
}

function saveSchedule(items) {
  try {
    localStorage.setItem(SCHEDULE_KEY, JSON.stringify(items));
  } catch (error) {
   
  }
}

function notify(message) {
  if ("Notification" in window) {
    if (Notification.permission === "granted") {
      new Notification("Schedule Reminder", { body: message });
      return true;
    }
  }
  return false;
}

export default function App() {
  const [endAt, setEndAt] = useState(() => toLocalInputValue(new Date()));
  const [notes, setNotes] = useState(() => loadNotes());
  const [schedule, setSchedule] = useState(() => loadSchedule());
  const [scheduleLabel, setScheduleLabel] = useState("");
  const [scheduleTime, setScheduleTime] = useState(() => toLocalInputValue(new Date()));
  const [toast, setToast] = useState(null);
  const [showSchedule, setShowSchedule] = useState(false);
  const timersRef = useRef(new Map());

  const display = useMemo(() => formatDisplay(endAt), [endAt]);

  useEffect(() => {
    saveSchedule(schedule);
  }, [schedule]);

  useEffect(() => {
    const timers = timersRef.current;
    timers.forEach((timeoutId) => clearTimeout(timeoutId));
    timers.clear();

    schedule
      .filter((item) => !item.triggered)
      .forEach((item) => {
        const target = new Date(item.time).getTime();
        const delay = target - Date.now();
        if (Number.isNaN(target)) return;
        if (delay <= 0) {
          handleTrigger(item);
          return;
        }
        const timeoutId = setTimeout(() => handleTrigger(item), delay);
        timers.set(item.id, timeoutId);
      });

    return () => {
      timers.forEach((timeoutId) => clearTimeout(timeoutId));
      timers.clear();
    };
  }, [schedule]);

  const handleTrigger = (item) => {
    setSchedule((prev) =>
      prev.map((entry) => (entry.id === item.id ? { ...entry, triggered: true } : entry))
    );

    const message = item.label ? `${item.label} (${formatDisplay(item.time)})` : formatDisplay(item.time);
    const usedSystem = notify(message);
    setToast({
      message: usedSystem
        ? `Notification sent: ${message}`
        : `Reminder: ${message}`
    });
  };

  const handleNotesChange = (event) => {
    const value = event.target.value;
    setNotes(value);
    saveNotes(value);
  };

  const handleAddSchedule = () => {
    if (!scheduleTime) return;
    const newItem = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      time: scheduleTime,
      label: scheduleLabel.trim(),
      createdAt: new Date().toISOString(),
      triggered: false
    };
    setSchedule((prev) => [newItem, ...prev]);
    setScheduleLabel("");
    setShowSchedule(true);
  };

  const handleRemoveSchedule = (id) => {
    setSchedule((prev) => prev.filter((item) => item.id !== id));
  };

  const handleRequestPermission = async () => {
    if (!("Notification" in window)) {
      setToast({ message: "Notifications not supported in this browser." });
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      setToast({ message: "Notifications enabled." });
    } else {
      setToast({ message: "Notifications blocked. Reminders will appear in-app." });
    }
  };

  const upcoming = schedule
    .filter((item) => !item.triggered)
    .sort((a, b) => new Date(a.time) - new Date(b.time));

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" />
          <div>
            <p className="kicker">Conflict-Free Console</p>
            <h1>Project End Schedule</h1>
          </div>
        </div>
        <div className="topbar-meta">
          <div className="pill">Local Display</div>
          <div className="clock">{new Date().toLocaleDateString()}</div>
        </div>
      </header>

      {toast && (
        <div className="toast" role="status">
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)}>Dismiss</button>
        </div>
      )}

      <main className="layout">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>End Date & Time</h2>
              <p className="panel-subtext">Shown locally only. No data is synced.</p>
            </div>
            <div className="status-chip">Ready</div>
          </div>

          <div className="readout">
            <div className="readout-label">END TIMESTAMP</div>
            <div className="readout-value">{display}</div>
          </div>

          <div className="control-row">
            <label htmlFor="endAt">Adjust end date/time</label>
            <input
              id="endAt"
              type="datetime-local"
              value={endAt}
              onChange={(event) => setEndAt(event.target.value)}
            />
          </div>
        </section>

        <section className="panel compact">
          <div className="panel-header">
            <div>
              <h2>Notes</h2>
              <p className="panel-subtext">Auto-saved locally after every change.</p>
            </div>
            <div className="status-chip active">Saved Locally</div>
          </div>
          <textarea
            className="notes"
            rows={8}
            value={notes}
            onChange={handleNotesChange}
            placeholder="Add inspection notes, handoff comments, or shift context..."
          />
          <div className="note-footer">
            <span className="muted">Stored in this browser only.</span>
            <span className="note-count">{notes.length} chars</span>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Schedule Reminder</h2>
              <p className="panel-subtext">Saved locally and notifies when due.</p>
            </div>
            <button className="ghost" onClick={() => setShowSchedule((prev) => !prev)}>
              {showSchedule ? "Hide" : "Add Container"}
            </button>
          </div>

          <div className={`schedule-body ${showSchedule ? "open" : ""}`}>
            <div className="control-row">
              <label htmlFor="scheduleLabel">Reminder label</label>
              <input
                id="scheduleLabel"
                type="text"
                value={scheduleLabel}
                onChange={(event) => setScheduleLabel(event.target.value)}
                placeholder="Inspection window, handoff, safety check..."
              />
            </div>

            <div className="control-row">
              <label htmlFor="scheduleTime">Reminder time</label>
              <input
                id="scheduleTime"
                type="datetime-local"
                value={scheduleTime}
                onChange={(event) => setScheduleTime(event.target.value)}
              />
            </div>

            <div className="schedule-actions">
              <button onClick={handleAddSchedule}>Save Reminder</button>
              <button className="ghost" onClick={handleRequestPermission}>
                Enable Notifications
              </button>
            </div>
          </div>

          <div className="schedule-list">
            <div className="schedule-header">
              <h3>Upcoming</h3>
              <span className="muted">{upcoming.length} pending</span>
            </div>
            {upcoming.length === 0 && <p className="muted">No upcoming reminders.</p>}
            {upcoming.map((item) => (
              <div key={item.id} className="schedule-item">
                <div>
                  <div className="schedule-title">{item.label || "Untitled Reminder"}</div>
                  <div className="schedule-time">{formatDisplay(item.time)}</div>
                </div>
                <button className="ghost" onClick={() => handleRemoveSchedule(item.id)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="panel compact">
          <h3>System Summary</h3>
          <ul className="summary">
            <li className="summary-active">
              <span>Storage</span>
              <strong>Local Active</strong>
            </li>
            <li className="summary-active">
              <span>Sync</span>
              <strong>Off</strong>
            </li>
            <li className="summary-active">
              <span>Mode</span>
              <strong>Live Local View</strong>
            </li>
          </ul>
          <div className="divider" />
          <p className="muted">
            Notes and schedule reminders persist in local storage. No network or server storage is used.
          </p>
        </section>
      </main>
    </div>
  );
}
