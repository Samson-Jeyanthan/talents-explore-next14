import {
  getCountriesAction,
  getLanguagesAction,
  getMainCategoriesAction,
} from "@/actions/utils.action";
import { ParentCreatePostShareForm } from "@/components/multiStepForms";
const Share = async () => {
  const langData = await getLanguagesAction();
  const mainCategoryData = await getMainCategoriesAction(true);
  const countryData = await getCountriesAction();

  return (
    <section className="w-full py-8 2xl:max-w-screen-xl">
      <ParentCreatePostShareForm
        langData={langData}
        mainCategoryData={mainCategoryData}
        countryData={countryData}
        formType="SHARELINK"
      />
    </section>
  );
};

export default Share;
