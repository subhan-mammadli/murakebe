import { useEffect } from 'react';

import { isKidsEdition } from '@/lib/native';

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = isKidsEdition() ? title.replace('murakebe', 'Murakebe Kids') : title;
  }, [title]);
}
