import React, {useState} from "react";
import {useLanguage} from "./language";

export function AccountForm({field, username, save, cancel, onSaved}) {
  const {t} = useLanguage();
  const editingName = field === "username";
  const [newUsername, setNewUsername] = useState(username);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nameChanged = newUsername.normalize("NFKC").trim() !== username;

  async function submit(event) {
    event.preventDefault();
    if (busy || (editingName && !nameChanged)) return;
    const data = new FormData(event.currentTarget);
    const currentPassword = data.get("currentPassword");
    const newPassword = data.get("newPassword");
    if (!editingName && newPassword !== data.get("confirmation")) {
      setError("The two new passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await save(editingName
        ? {previousUsername: username, username: newUsername, currentPassword}
        : {currentPassword, newPassword});
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="account-edit-form">
    <input type="text" name="username" autoComplete="username" value={username} readOnly hidden/>
    {editingName && <label>{t("New username")}
      <input type="text" name="newUsername" value={newUsername} onChange={e => setNewUsername(e.target.value)}
        autoComplete="off" autoCapitalize="none"
        autoCorrect="off" spellCheck={false} required maxLength={64} dir="auto" data-initial-focus/>
    </label>}
    <label>{t("Current password")}
      <input name="currentPassword" type="password" autoComplete="current-password" required maxLength={256}
        data-initial-focus={editingName ? undefined : true}/>
    </label>
    {!editingName && <>
      <label>{t("New password")}
        <input name="newPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={256}
          placeholder={t("At least 8 characters")}/>
      </label>
      <label>{t("Confirm new password")}
        <input name="confirmation" type="password" autoComplete="new-password" required minLength={8} maxLength={256}/>
      </label>
    </>}
    <p className="account-hint">{t(editingName
      ? "Next time, sign in with your new username and the same password."
      : "Other devices will need to sign in with your new password.")}</p>
    {error && <p role="alert" className="account-error">{t(error)}</p>}
    <div className="modal-footer">
      <button className="btn" type="button" onClick={cancel} disabled={busy}>{t("Cancel")}</button>
      <button className="btn primary" disabled={busy || (editingName && !nameChanged)}>
        {t(editingName ? "Save username" : "Save new password")}
      </button>
    </div>
  </form>;
}

export function DeleteAccountForm({username, busy, confirm, cancel}) {
  const {t} = useLanguage();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy || !password) return;
    setError("");
    try {
      await confirm(password);
    } catch (err) {
      setError(err.message);
    }
  }
  return <form className="account-edit-form" onSubmit={submit}>
    <p className="delete-account-copy">{t("Deleting “{username}” permanently removes its courses, conversations, notes, practice records and uploaded files.", {username})}</p>
    <input type="text" name="username" autoComplete="username" value={username} readOnly hidden/>
    <label>{t("Current password")}
      <input type="password" name="currentPassword" autoComplete="current-password" required maxLength={256}
        value={password} onChange={e => setPassword(e.target.value)} data-initial-focus disabled={busy}/>
    </label>
    {error && <p role="alert" className="account-error">{t(error)}</p>}
    <div className="modal-footer">
      <button className="btn" type="button" onClick={cancel} disabled={busy}>{t("Cancel")}</button>
      <button className="btn danger" type="submit" disabled={busy || !password}>
        {t(busy ? "Deleting…" : "Permanently delete account")}
      </button>
    </div>
  </form>;
}
