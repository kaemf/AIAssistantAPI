import { OpenAI } from 'openai';
import axios from "axios";
import FormData from "form-data";
import fs from 'fs';
import dotenv from "dotenv";

dotenv.config();

const client = new OpenAI({ apiKey: process.env.GPT }),
  API_URL = 'https://api.openai.com/v1',
  HEADERS = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${process.env.GPT}`,
    'OpenAI-Beta': 'assistants=v2',
  };

export async function transcribeAudio(audioUrl: string, local?: boolean): Promise<string | null> {
    try {
      const audio = local ? fs.createReadStream(audioUrl) : Buffer.from((await axios.get(audioUrl, { responseType: "arraybuffer" })).data),

      formData = new FormData();
      formData.append("file", audio, "audio.ogg");
      formData.append("model", "whisper-1");

      const response = await axios.post("https://api.openai.com/v1/audio/transcriptions", formData, {
        headers: {
          Authorization: `Bearer ${process.env.GPT}`,
          ...formData.getHeaders(),
        },
      });

      fs.unlink(audioUrl, (err) => {
          if (err) {
            console.error(`Error deleting file: ${err}`);
          } else {
            console.log(`File ${audioUrl} deleted.`);
          }
      });

      return response.data.text;
  } catch (error: any) {
    console.error("Error while transcribing audio:", error);
    return null;
  }
}

export async function askChatGPT(prompt: string): Promise<string | null> {
    try {
        const response = await client.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [{ role: "user", content: prompt }],
        });

        return response.choices[0]?.message.content || "No response";
    } catch (error: any) {
        console.error("Ошибка при запросе к GPT:", error);
        return null;
    }
}

export async function sendMessageToAssistant(messageContent: string) {
  try {
    const { data: thread } = await axios.post(`${API_URL}/threads`, {}, { headers: HEADERS }),
      threadId = thread.id;
    console.log('Created new thread /w ID:', threadId);

    await axios.post(`${API_URL}/threads/${threadId}/messages`, { role: 'user', content: messageContent }, { headers: HEADERS });
    console.log('Message sent.');

    const { data: run } = await axios.post(`${API_URL}/threads/${threadId}/runs`, { assistant_id: process.env.ASSISTANT_ID }, { headers: HEADERS });
    console.log('Assistant started, Run ID:', run.id);

    let runStatus = 'in_progress';
    while (runStatus === 'in_progress' || runStatus === 'queued') {
      await new Promise(resolve => setTimeout(resolve, 2000)); // 2 s
      const { data: runStatusResponse } = await axios.get(`${API_URL}/threads/${threadId}/runs/${run.id}`, { headers: HEADERS });
      runStatus = runStatusResponse.status;
      console.log('Status: ', runStatus);
    }

    if (runStatus !== 'completed') {
      console.warn('Error. Assistant not completed processing.');
      return;
    }

    const { data: messagesResponse } = await axios.get(`${API_URL}/threads/${threadId}/messages`, { headers: HEADERS }),
      assistantMessage = messagesResponse.data.reverse().find((msg: any) => msg.role === 'assistant');

    if (assistantMessage) {
      console.log('Final Response: ', assistantMessage.content[0]);
      return JSON.parse(assistantMessage.content[0].text.value);
    } else {
      console.warn('Error. Assistant did not respond.');
    }
  } catch (error) {
    console.error('Error while working with assistant: ', error);
  }
}