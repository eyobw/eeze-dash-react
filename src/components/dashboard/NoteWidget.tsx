import InlineEdit from '@/components/common/InlineEdit';

interface Props {
  text: string;
  onChange: (text: string) => void;
}

export default function NoteWidget({ text, onChange }: Props) {
  return (
    <div className="h-full overflow-auto p-2 text-sm text-gray-800">
      <InlineEdit
        value={text}
        onCommit={onChange}
        multiline
        ariaLabel="Edit note"
        placeholder="Empty note — click to edit"
        displayClassName="block w-full cursor-text whitespace-pre-wrap"
        inputClassName="block w-full h-full min-h-24 resize-none border rounded p-1 text-sm"
      />
    </div>
  );
}
