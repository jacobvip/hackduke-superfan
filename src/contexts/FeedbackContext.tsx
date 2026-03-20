import { createContext, useContext, useState, ReactNode } from "react";

interface FeedbackContextType {
  pageLabel: string | null;
  setPageLabel: (label: string | null) => void;
}

const FeedbackContext = createContext<FeedbackContextType>({
  pageLabel: null,
  setPageLabel: () => {},
});

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [pageLabel, setPageLabel] = useState<string | null>(null);

  return (
    <FeedbackContext.Provider value={{ pageLabel, setPageLabel }}>
      {children}
    </FeedbackContext.Provider>
  );
}

export const useFeedback = () => useContext(FeedbackContext);
