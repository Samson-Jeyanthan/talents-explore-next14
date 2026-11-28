"use client";

import ExpandableDescription from "@/components/others/ExpandableDescription";
import { TPostProps } from "@/types/post.types";

type Props = {
  postData: TPostProps;
};

const PostInfo = ({ postData }: Props) => {
  return (
    <div className="flex w-full flex-col gap-2 text-sm text-light-500">
      <h2 className="font-medium text-light-900">Description</h2>
      <ExpandableDescription
        text={postData?.about?.description}
        className="text-justify text-sm text-light-700"
      />
    </div>
  );
};

export default PostInfo;
