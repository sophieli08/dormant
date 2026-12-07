import { BottomSheet } from '@/components/BottomSheet';
import { useWindowDimensions } from 'react-native';
import { useKeyboardInset } from '@/lib/keyboard';
import { type CommentsPost, CommentsThread } from './CommentsThread';

export type { CommentsPost };
type Props = { post: CommentsPost; visible: boolean; onClose: () => void; onChanged?: (count: number) => void };

// The feed's Comments sheet: a post's comments (CommentsThread.tsx) in a bottom sheet.
export function CommentsSheet({ post, visible, onClose, onChanged }: Props) {
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardInset(); // typing a comment: the list gets shorter, so the sheet fits above the keyboard
  return (
    <BottomSheet visible={visible} title="Comments" onClose={onClose}>
      {/* a fixed height, so the sheet doesn't jump when the comments arrive or one is added */}
      <CommentsThread post={post} active={visible} onChanged={onChanged} scrollStyle={{ height: Math.round((height - keyboard) * 0.5) }} />
    </BottomSheet>
  );
}
