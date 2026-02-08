import { useSearchParams } from 'react-router-dom';

export function useSessionId(): string | undefined {
  const [searchParams] = useSearchParams();
  return searchParams.get('id') || undefined;
}
