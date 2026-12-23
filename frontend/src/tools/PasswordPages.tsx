import { useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import { TOOLS } from './list';
import { resultOf } from './result';
import { SinglePdf, type Work } from './SinglePdf';

export const AddPasswordPage = () => (
  <SinglePdf tool={TOOLS.addPassword}>{(work) => <AddPassword {...work} />}</SinglePdf>
);

function AddPassword({ file: { name, pdf }, busy, make }: Work) {
  const [shown, setShown] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password'));
    void make(async () => resultOf(`${name} (locked).pdf`, await pdf.withPassword(password), { password }));
  };
  return (
    <form onSubmit={submit} className="paper max-w-md space-y-5 p-6 sm:p-8">
      <label className="block font-medium">
        New password
        <input
          name="password"
          type={shown ? 'text' : 'password'}
          required
          autoFocus
          autoComplete="new-password"
          maxLength={100}
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5 font-normal"
        />
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={shown}
          onChange={(event) => setShown(event.target.checked)}
          className="h-4 w-4 accent-brand-600"
        />
        Show what I type
      </label>
      <p className="text-gray-700">
        Write it down somewhere safe. Nobody can open the PDF without it, and it can't be recovered.
      </p>
      <Button size="lg" type="submit" isLoading={busy}>
        Add the password
      </Button>
    </form>
  );
}

export const RemovePasswordPage = () => (
  // Someone who knows the password may have the PDF without it.
  <SinglePdf tool={TOOLS.removePassword} onlyReads>
    {(work) => <RemovePassword {...work} />}
  </SinglePdf>
);

function RemovePassword({ file: { name, password, pdf }, busy, make }: Work) {
  if (password === undefined) {
    return (
      <p role="status" className="paper max-w-md p-6">
        {pdf.info.canEdit
          ? "This PDF doesn't ask for a password, so there is nothing to remove."
          : "This PDF opens without a password, but its settings don't allow changes. This tool can't lift that."}
      </p>
    );
  }
  return (
    <div className="paper max-w-md space-y-5 p-6 sm:p-8">
      <p>The new file will open for anyone, without a password.</p>
      <Button
        size="lg"
        isLoading={busy}
        onClick={() => make(async () => resultOf(`${name} (unlocked).pdf`, await pdf.withoutPassword()))}
      >
        Remove the password
      </Button>
    </div>
  );
}
