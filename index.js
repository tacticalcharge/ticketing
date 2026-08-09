/*
----------------------------------------  Imports  ----------------------------------------
*/
import { Client, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField, MessageFlags, ChannelType } from "discord.js";
import dotenv from "dotenv";
import fs from "fs";
/*
----------------------------------------  Setup  ----------------------------------------
*/
dotenv.config()

const client = new Client({
  intents: [
	"Guilds",
	"GuildMessages",
	"MessageContent",
  ],
});

client.on("clientReady", () => {
  console.log(`Logged in as ${client.user.tag}!`);
  import("./src/ticket_dashboard.js");
});


/*
----------------------------------------  Main Code  ----------------------------------------
*/
function requestTicketclose(channelId, msg) {
  if (!msg.channel?.name?.startsWith("ticket-")) return msg.reply({ content: "This command can only be used in a ticket channel.", ephemeral: true });

  const ticketJson = JSON.parse(fs.readFileSync(`./src/tickets/${channelId}.json`, "utf8"));
  if (ticketJson.status === "closed") return msg.reply({ content: "This ticket is already closed.", ephemeral: true });
    const confirmationRow = new ActionRowBuilder()
    .addComponents(
      new ButtonBuilder()
        .setCustomId("confirm_close")
        .setLabel("Yes")
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId("cancel_close")
        .setLabel("No")
        .setStyle(ButtonStyle.Secondary)
    )
    msg.reply({ content:" Are you sure you would like to close the ticket?", components: [confirmationRow]})
}

async function closeTicket(channelId, msg) {
  if (msg.channel?.name?.startsWith("ticket-")) {
    const close_embed = new EmbedBuilder()
      .setColor('#FFFF00')
      .setDescription(`Ticket Closed by ${msg.user || msg.author}`)
    const row = new ActionRowBuilder()
      .addComponents(
        new ButtonBuilder()
          .setCustomId("Transcript")
          .setLabel("📄 Transcript")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("Open")
          .setLabel("🔓 Open")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("Delete")
          .setLabel("🗑️ Delete")
          .setStyle(ButtonStyle.Danger)
      );

    const channel = client.channels.cache.get(channelId);
    if (!channel) return;

    const filePath = `./src/tickets/${channelId}.json`;
    const ticketJson = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const closeMsg = await channel.send({ embeds: [close_embed], components: [row] });
    const updatedData = {
      ...ticketJson,
      status: "closed",
      closeMsgId: closeMsg.id,
      closedAt: new Date().toISOString(),
      closedBy: msg.user?.id || msg.author?.id
    };

    fs.writeFileSync(filePath, JSON.stringify(updatedData, null, 2));

    channel.permissionOverwrites.edit(ticketJson.userId, { ViewChannel: false });
  }
}

async function transcriptTicket(channelId, msg, startId, endId) {
  const channel = client.channels.cache.get(channelId);
  if (!channel) return;

  const messages = [];
  let before = endId;

  while (true) {
    const batch = await channel.messages.fetch({ limit: 100, before });
    if (batch.size === 0) break;
    for (const message of batch.values()) {
      messages.push(message);
      if (message.author.bot) continue;
      if (message.id === startId) {
        return messages.reverse();
      }
    }

    before = batch.last().id;
  }

  return messages.reverse();
}



client.on("messageCreate", async (msg) => {
  if (msg.author.bot) return;
  if (msg.content.startsWith("!")) {
    const command = msg.content.slice(1).trim().toLowerCase();

    switch (command) {
      case "setup":
        if (msg.member?.permissions.has(PermissionsBitField.Flags.Administrator)) {
          const { default: CreateDashboard } = await import("./src/ticket_dashboard.js");
          CreateDashboard(client, msg.guild.iconURL(), msg.guild.name, msg.guild.id, msg.channel.id);
          msg.reply("Ticket dashboard created successfully!");
        }
        break;
      case "close":
        requestTicketclose(msg.channel.id, msg);
        break;
      default:
        break;
    }
  }
});

client.on("interactionCreate", async (interaction) => {
  if (interaction.isButton()) {
    switch (interaction.customId) {
      case "create_ticket": {
        const embed = new EmbedBuilder()
          .setColor('#00ff15')
          .setTitle('Support Ticket')
          .setDescription(`Hello ${interaction.user.username}! Support will be with you shortly.`)
          .setAuthor({ name: interaction.user.username, iconURL: interaction.user.displayAvatarURL() })
          .setFooter({ text: 'Support Ticket' })
          .setTimestamp();

        const row = new ActionRowBuilder()
          .addComponents(
            new ButtonBuilder()
              .setCustomId("close_ticket")
              .setLabel("🔒 Close Ticket")
              .setStyle(ButtonStyle.Danger)
          );

        await interaction.reply({ content: "Creating your ticket...", flags: MessageFlags.Ephemeral });
        try {
          const ticketChannel = await interaction.guild.channels.create({
            name: `ticket-${interaction.user.username}`,
            type: 0,
            parent: process.env.TICKET_CATEGORY_ID,
          });
          const welcomeMsg = await ticketChannel.send({ embeds: [embed], components: [row] });
          fs.writeFileSync(`./src/tickets/${ticketChannel.id}.json`, JSON.stringify({ userId: interaction.user.id, channelId: ticketChannel.id, status: "open", firstMsgId: welcomeMsg.id, createdAt: new Date().toISOString() }));

          await ticketChannel.permissionOverwrites.create(interaction.user.id, {
            ViewChannel: true,
            SendMessages: true,
            AttachFiles: true,
          });

          await ticketChannel.permissionOverwrites.create(process.env.SUPPORT_ROLE_ID, {
            ViewChannel: true,
            SendMessages: true,
            AttachFiles: true,
          });

          await interaction.editReply({ content: `Your ticket has been created: ${ticketChannel}` });
        } catch (err) {
            console.error(err);
            await interaction.editReply({ content: "An error occurred while creating your ticket." });
        }
        break;
      }
      case "Transcript": {
        if (interaction.user.id !== "612273903443902515") return interaction.reply({ content: "Transcript feature is not implemented yet.", ephemeral: true }).catch(console.error);
        const ticketJson = JSON.parse(fs.readFileSync(`./src/tickets/${interaction.channel.id}.json`, "utf8"));

        const author = await client.users.fetch(ticketJson.userId);
        const transcriptContent = await transcriptTicket(interaction.channel.id, interaction, ticketJson.firstMsgId, ticketJson.closeMsgId) || [];
        const transcriptText = transcriptContent.map(msg => `${msg.author.tag}: ${msg.content}`).join("\n") || "No transcript available.";

        fs.writeFileSync(`./src/transcripts/${interaction.channel.id}_transcript.txt`, transcriptText);

        const transcriptChannel = client.channels.cache.get(process.env.TRANSCRIPT_CHANNEL_ID);
        if (!transcriptChannel) return interaction.reply({ content: "Transcript channel not found.", ephemeral: true }).catch(console.error);

        if (transcriptChannel.type !== ChannelType.GuildForum) return interaction.reply({ content: "Transcript channel is not a forum channel.", ephemeral: true }).catch(console.error);

        const transcriptEmbed = new EmbedBuilder()
          .setColor(0x0099ff)
          .setTitle(`Transcript for ${author.username}`)
          .setDescription(transcriptText)
          .setFooter({ text: `Ticket ID: ${interaction.channel.id}` })
          .setTimestamp();

        const thread = await transcriptChannel.threads.create({
          name: `transcript-${author.username} - (${new Date().toISOString().split('T')[0]})`,
          message: { embeds: [transcriptEmbed] }
        });

        return interaction.reply({ content: `Transcript created in ${thread}.`}).catch(console.error);
      }

      case "confirm_close":
        await closeTicket(interaction.channel.id, interaction);
        interaction.message.delete().catch(console.error);
        break;
      case "cancel_close":
        interaction.message.delete().catch(console.error);
        break;
      case "close_ticket":
        requestTicketclose(interaction.channel.id, interaction);
        break;
      case "Delete": {
        const ticketJson = JSON.parse(fs.readFileSync(`./src/tickets/${interaction.channel.id}.json`, "utf8"));
        await interaction.reply({ content: "Deleting ticket in 5 seconds...", flags: MessageFlags.Ephemeral });
        setTimeout(async () => {
          try {
            fs.unlinkSync(`./src/tickets/${interaction.channel.id}.json`);
          } catch (err) {
            console.error(err);
          }
          await interaction.channel.delete();
        }, 5000);
        break;
      }
      case "Open": {
    	const ticketJson = JSON.parse(fs.readFileSync(`./src/tickets/${interaction.channel.id}.json`, "utf8"));
      if (ticketJson.status === "open") return interaction.reply({ content: "Ticket is already open.", flags: MessageFlags.Ephemeral });
    	const updatedData = {
    	  ...ticketJson,
    	  status: "open",
    	  reopenedAt: new Date().toISOString(),
    	  reopenedBy: interaction.user.id
    	};

    	fs.writeFileSync(`./src/tickets/${interaction.channel.id}.json`, JSON.stringify(updatedData, null, 2));
        interaction.channel.permissionOverwrites.edit(ticketJson.userId, { ViewChannel: true });
        interaction.reply({ content: "🔓 Ticket reopened."});
        break;
      }
      default:
        console.log("Unknown button interaction: " + interaction.customId);
        interaction.reply({ content: "Unknown button interaction.", flags: MessageFlags.Ephemeral });
        break;
    }
  }
});



// Login
client.login(process.env.TOKEN);