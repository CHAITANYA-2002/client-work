import type { Vertical } from "../core/types";

/** "What's bothering you?" tiles on the patient site: a picture and two words. */
export interface Concern {
  id: string;
  icon: ConcernIcon;
  en: string;
  dv: string;
  /** sent to Aria as the patient's own words */
  sayEn: string;
  sayDv: string;
  serviceId: string;
}

export type ConcernIcon =
  | "pimples" | "hair" | "spots" | "razor" | "itch" | "wrinkle" | "glow" | "unsure" | "tooth" | "yellow" | "braces"
  | "broken" | "missing" | "brush" | "child" | "cavity" | "lips" | "face" | "drip";

const c = (id: string, icon: ConcernIcon, en: string, dv: string, serviceId: string, sayEn: string, sayDv: string): Concern => ({ id, icon, en, dv, serviceId, sayEn, sayDv });

export const CONCERNS: Record<Vertical, Concern[]> = {
  skin: [
    c("acne", "pimples", "Pimples", "मुँहासे", "acne", "I have pimples. What does it cost? I want to book.", "मुँहासे हैं, कितना लगेगा? बुक करना है"),
    c("hair", "hair", "Hair fall", "बाल झड़ना", "hairconsult", "I have hair fall. What does it cost? I want to book.", "बाल झड़ रहे हैं, कितना लगेगा? बुक करना है"),
    c("spots", "spots", "Dark spots", "दाग-धब्बे", "pigment", "I have dark spots. What does it cost? I want to book.", "दाग-धब्बे हैं, कितना लगेगा? बुक करना है"),
    c("unwanted", "razor", "Unwanted hair", "अनचाहे बाल", "laser", "I want laser hair removal. What does it cost? I want to book.", "अनचाहे बाल हटाने हैं, कितना लगेगा? बुक करना है"),
    c("itch", "itch", "Itching or rash", "खुजली", "consult", "I have itching and a rash. What does it cost? I want to book.", "खुजली है, डॉक्टर को दिखाना है, कितना लगेगा?"),
    c("glow", "glow", "Glow for a function", "शादी से पहले चमक", "hydra", "I want a glow facial. What does it cost? I want to book.", "चमक के लिए फेशियल चाहिए, कितना लगेगा? बुक करना है"),
    c("wrinkle", "wrinkle", "Wrinkles", "झुर्रियाँ", "botox", "I have wrinkles. What does it cost? I want to book.", "झुर्रियाँ हैं, कितना लगेगा? बुक करना है"),
    c("unsure", "unsure", "I don't know", "समझ नहीं आ रहा", "consult", "I'm not sure what I need", "समझ नहीं आ रहा क्या करवाऊँ"),
  ],
  dental: [
    c("ache", "tooth", "Tooth pain", "दाँत में दर्द", "toothache", "I have a toothache. What does it cost? I want to book.", "दाँत में दर्द है, कितना लगेगा? बुक करना है"),
    c("clean", "brush", "Cleaning", "दाँतों की सफाई", "cleaning", "I need a cleaning. What does it cost? I want to book.", "दाँतों की सफाई करवानी है, कितना लगेगा? बुक करना है"),
    c("yellow", "yellow", "Yellow teeth", "पीले दाँत", "whitening", "I want teeth whitening. What does it cost? I want to book.", "पीले दाँत चमकाने हैं, कितना लगेगा? बुक करना है"),
    c("cavity", "cavity", "Cavity", "कीड़ा लगा है", "filling", "I have a cavity. What does it cost? I want to book.", "दाँत में कीड़ा है, कितना लगेगा? बुक करना है"),
    c("braces", "braces", "Crooked teeth", "टेढ़े दाँत", "aligners", "I have crooked teeth. What does it cost? I want to book.", "टेढ़े दाँत हैं, कितना लगेगा? बुक करना है"),
    c("missing", "missing", "Missing tooth", "दाँत नहीं है", "implant", "I have a missing tooth. What does it cost? I want to book.", "नकली दाँत लगवाना है, कितना लगेगा? बुक करना है"),
    c("child", "child", "For my child", "बच्चे के लिए", "checkup", "I want a checkup for my child. What does it cost? I want to book.", "बच्चे के दाँतों की जाँच करवानी है, कितना लगेगा? बुक करना है"),
    c("unsure", "unsure", "I don't know", "समझ नहीं आ रहा", "checkup", "I'm not sure what I need", "समझ नहीं आ रहा क्या करवाऊँ"),
  ],
  medspa: [
    c("wrinkle", "wrinkle", "Fine lines", "लकीरें", "botox", "I have wrinkles. What does it cost? I want to book.", "चेहरे पर झुर्रियाँ हैं, कितना लगेगा? बुक करना है"),
    c("glow", "glow", "Dull skin", "बेजान त्वचा", "hydrafacial", "I want a glow facial. What does it cost? I want to book.", "चमक के लिए फेशियल चाहिए, कितना लगेगा? बुक करना है"),
    c("lips", "lips", "Fuller lips", "होंठ", "lip", "I want lip filler. What does it cost? I want to book.", "होंठ फिलर करवाना है, कितना लगेगा? बुक करना है"),
    c("spots", "spots", "Dark spots", "दाग-धब्बे", "peel", "I have dark spots. What does it cost? I want to book.", "दाग-धब्बे हैं, कितना लगेगा? बुक करना है"),
    c("scars", "pimples", "Acne scars", "मुँहासों के निशान", "microneedling", "I have acne scars. What does it cost? I want to book.", "मुँहासों के निशान हैं, कितना लगेगा? बुक करना है"),
    c("unwanted", "razor", "Unwanted hair", "अनचाहे बाल", "laser", "I want laser hair removal. What does it cost? I want to book.", "अनचाहे बाल हटाने हैं, कितना लगेगा? बुक करना है"),
    c("energy", "drip", "Low energy", "थकान", "iv", "I want an IV drip. What does it cost? I want to book.", "विटामिन ड्रिप लेनी है, कितना लगेगा? बुक करना है"),
    c("unsure", "unsure", "I don't know", "समझ नहीं आ रहा", "consult", "I'm not sure what I need", "समझ नहीं आ रहा क्या करवाऊँ"),
  ],
};
