// The teacher's workspace. Its parts are in components/organize.
import { Workspace } from '@/components/organize/shell';
import { WorkProvider } from '@/components/organize/work';

export default function Organize() {
  return <WorkProvider><Workspace /></WorkProvider>;
}
