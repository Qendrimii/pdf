import type { FormEvent } from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

interface Props {
  title: string;
  /** The last password was wrong. */
  again: boolean;
  note: string;
  onPassword: (password: string) => void;
  onClose: () => void;
}

export function PasswordDialog({ title, again, note, onPassword, onClose }: Props) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onPassword(String(new FormData(event.currentTarget).get('password')));
  };
  return (
    <Modal onClose={onClose} title={title}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm text-gray-700">
          Password
          <input
            name="password"
            type="password"
            autoFocus
            autoComplete="off"
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-base"
          />
        </label>
        {again && (
          <p role="alert" className="text-sm text-red-700">
            That password is not right.
          </p>
        )}
        <p className="text-sm text-gray-600">{note}</p>
        <div className="flex justify-end">
          <Button type="submit">Open</Button>
        </div>
      </form>
    </Modal>
  );
}
