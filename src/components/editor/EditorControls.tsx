import { useRef, useState, type ReactNode } from 'react';
import { errorText, publishItem } from '../../lib/api';
import { uploadImage } from '../../utils/imageUpload';
import type { ClassicContent as CustomContent } from '../../utils/customLibrary';
import { readLibrary, type LibraryKind } from '../../utils/customLibrary';

export function useEditorActions<T>(value: T, parse: (value: unknown) => T, save: (value: T) => void) {
  const [status, setStatus] = useState({ message: '' });
  const setMessage = (message: string) => setStatus({ message });
  function run(action: () => void, success: string) {
    try {
      action();
      setMessage(success);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ดำเนินการไม่สำเร็จ');
    }
  }
  return {
    message: status.message,
    save: () => run(() => save(parse(value)), 'บันทึกแล้ว พร้อมใช้ใน Sandbox'),
    download: (name: string) => run(() => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(parse(value), null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'ส่งออกไฟล์แล้ว'),
    importFile: async (file: File, update: (value: T) => void) => {
      try {
        update(parse(JSON.parse(await file.text())));
        setMessage('นำเข้าแล้ว กดบันทึกเพื่อนำไปเล่น');
      } catch (error) {
        setMessage(error instanceof SyntaxError ? 'ไฟล์ JSON อ่านไม่ได้' : error instanceof Error ? error.message : 'นำเข้าไม่สำเร็จ');
      }
    },
  };
}

export function EditorActions({ onSave, disabled, onExport, onImport, message }: {
  onSave: () => void; disabled?: boolean; onExport?: () => void; onImport?: (file: File) => void; message: string;
}) {
  return <div>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="studio-primary" onClick={onSave} disabled={disabled}>บันทึก</button>
      {onExport && <button type="button" onClick={onExport} disabled={disabled}>Export JSON</button>}
      {onImport && <label className="studio-import">Import JSON
        <input type="file" accept=".json,application/json" onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) onImport(file);
          event.currentTarget.value = '';
        }} />
      </label>}
    </div>
    <p role="status" className="studio-status">{message}</p>
  </div>;
}

export function Field({ name, children }: { name: string; children: ReactNode }) {
  return <label className="grid gap-1">{name}{children}</label>;
}

export function LibraryPicker({ kind, id, onSelect, onNew }: {
  kind: LibraryKind; id: string; onSelect: (id: string) => void; onNew: () => void;
}) {
  const items = readLibrary(kind);
  return <div className="flex items-end gap-2">
    <Field name="เปิดจากคลังในเครื่อง">
      <select value={items.some(item=>item.id===id) ? id : ''} onChange={e=>onSelect(e.target.value)}>
        <option value="" disabled>ฉบับร่างใหม่</option>
        {items.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </Field>
    <button type="button" onClick={onNew}>สร้างใหม่</button>
  </div>;
}

export function ImagePreview({ url, alt, onUpload }: {
  url?: string | undefined; alt: string; onUpload?: (url: string) => void;
}) {
  const [failed,setFailed] = useState('');
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function upload(file: File) {
    setBusy(true);
    setMessage('กำลังอัปโหลด…');
    try {
      const next = await uploadImage(file);
      if (input.current) onUpload?.(next);
      setMessage('อัปโหลดแล้ว กดบันทึกเพื่อใช้รูปนี้');
    } catch (error) { setMessage(errorText(error)); }
    finally { setBusy(false); }
  }
  return <>
    {onUpload && <label>อัปโหลดรูปสาธารณะ
      <input ref={input} type="file" accept="image/*" disabled={busy} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) void upload(file);
        event.currentTarget.value = '';
      }} />
    </label>}
    {message && <p role="status">{message}</p>}
    {!url && <small>ใช้ภาพเริ่มต้น</small>}
    {url && (failed === url || !/^(https?:\/\/|\/api\/assets\/)/i.test(url) ? <p>โหลดรูปไม่ได้</p>
      : <img className="studio-image" src={url} alt={alt} onError={() => setFailed(url)} />)}
  </>;
}

export function CloudSave<T extends NonNullable<CustomContent[keyof CustomContent]>>({ kind, read }: {
  kind: keyof CustomContent; read: () => T;
}) {
  const [name,setName] = useState('');
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await publishItem(kind,read(),name.trim());
      setStatus('บันทึกลงคลังออนไลน์แล้ว');
    } catch (error) { setStatus(errorText(error)); }
    finally { setBusy(false); }
  }
  return <div className="flex flex-wrap items-end gap-3 my-4">
    <Field name="ชื่อในคลังออนไลน์ (ชื่อเดิมจะบันทึกทับ)">
      <input value={name} maxLength={48} onChange={(event) => setName(event.target.value)} />
    </Field>
    <button disabled={busy || !name.trim()} onClick={save}>บันทึกออนไลน์</button>
    <p role="status">{status}</p>
  </div>;
}
