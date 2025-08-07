const {onDocumentCreated} = require("firebase-functions/v2/firestore");
const {setGlobalOptions} = require("firebase-functions/v2");
const {logger} = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();

// Optional: set maxInstances for cost control
setGlobalOptions({maxInstances: 10});

exports.sendChatNotification = onDocumentCreated(
    "chats/{chatId}/messages/{messageId}",
    async (event) => {
      try {
        const message = event.data.data();
        const chatId = event.params.chatId;
        const senderId = message.senderId;

        logger.info(`New message in chat ${chatId} from sender ${senderId}`);

        const chatDoc = await admin
            .firestore()
            .collection("chats")
            .doc(chatId)
            .get();

        if (!chatDoc.exists) {
          return;
        }

        const chatData = chatDoc.data();
        const participants = chatData.participants || [];
        const recipientId = participants.find((id) => id !== senderId);

        if (!recipientId) {
          return;
        }

        const userDoc = await admin
            .firestore()
            .collection("users")
            .doc(recipientId)
            .get();

        if (!userDoc.exists) {
          return;
        }

        const userData = userDoc.data();
        const fcmToken = userData.fcmToken;

        if (!fcmToken) {
          return;
        }

        logger.info(`Sending notification to recipient ${recipientId}`);

        const payload = {
          notification: {
            title: "New Message",
            body:
            message.text.length > 50 ?
              message.text.substring(0, 50) + "..." :
              message.text,
          },
          data: {
            chatId: chatId,
            type: "chat_message",
          },
        };

        return admin.messaging().sendToDevice(fcmToken, payload);
      } catch (error) {
        logger.error("Error sending notification:", error);
        return null;
      }
    },
);
