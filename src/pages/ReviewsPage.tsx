import React from 'react';
import { GuestReviewsSection } from '../components/GuestReviewsSection';

export const ReviewsPage: React.FC = () => {
  return (
    <div className="pt-20 bg-[#EFEAE0] text-[#1D201D]">
      <GuestReviewsSection mode="full" />
    </div>
  );
};
