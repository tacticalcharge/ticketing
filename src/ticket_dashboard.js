import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";

function CreateDashboard(client, GuildImageUrl, GuildName, GuildId, dashboardChannelId) {
	const embed = new EmbedBuilder()
		.setColor(0x0099FF)
		.setTitle("Support Tickets")
		.setDescription("To create a support ticket, press the button below.")
	
	const row = new ActionRowBuilder()
		.addComponents(
			new ButtonBuilder()
				.setCustomId("create_ticket")
				.setLabel("📩 Create Ticket")
				.setStyle(ButtonStyle.Primary)
		)
	
	client.channels.cache.get(dashboardChannelId).send({ embeds: [embed], components: [row] });
}
export default CreateDashboard;